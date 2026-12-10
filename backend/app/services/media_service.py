"""Socle média (T4d J1) : contrôler, ré-encoder et ranger les images envoyées.

Ce module ne connaît ni les recettes, ni les profils, ni la base de données. Il reçoit des
octets, rend un JETON, et sait retrouver ou supprimer les fichiers d'un jeton. Ce sont les
services métier (J2 : recettes, J3 : profils) qui l'appellent ; jamais une route directement.

Toute image envoyée est DÉCODÉE puis RÉ-ENCODÉE en WebP à partir de ses seuls pixels :
- les métadonnées (EXIF : position GPS, appareil, date ; XMP ; commentaires) ne survivent pas ;
- un fichier piégé (SVG porteur de script, « polyglotte » image + HTML) ne survit pas non plus :
  il est refusé, ou seuls ses pixels ressortent ;
- le format servi est toujours le même (WebP), quel que soit le format envoyé.

Rangement sur le disque (volume de données, jamais dans Git ni dans l'image Docker) :

    <media_dir>/recipes/<jeton>.webp          grande image (1 600 px au plus)
    <media_dir>/recipes/<jeton>.thumb.webp    vignette (480 px au plus)
    <media_dir>/profiles/<jeton>.webp         photo carrée (512 px au plus)
    <media_dir>/profiles/<jeton>.thumb.webp   petite photo carrée (128 px au plus)

⚠️ Fichiers et base ne sont PAS dans la même transaction. Règle pour les appelants (J2, J3) :
1. `save_image` (écrit les nouveaux fichiers, rend le jeton) ;
2. poser le jeton sur la ligne et `commit` ;
   - si le commit échoue : `delete_image(nouveau jeton)` ;
3. seulement après un commit réussi : `delete_image(ancien jeton)`.
Au pire, un incident laisse un fichier ORPHELIN (invisible, sans conséquence) ; jamais une ligne
qui pointe vers un fichier absent.
"""

import io
import logging
import os
import re
import secrets
import threading
from dataclasses import dataclass
from enum import StrEnum
from pathlib import Path

import pi_heif
from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import settings

logger = logging.getLogger(__name__)

# HEIC / HEIF (photos d'iPhone) : pi-heif ajoute à Pillow un DÉCODEUR seulement (licence plus
# permissive que pillow-heif, qui embarque aussi un encodeur). On n'écrit jamais de HEIC.
pi_heif.register_heif_opener()

# --- Bornes (décisions T4d du 09/12/2026, réglables ici) -----------------------------------
# Octets reçus : une photo de smartphone récent pèse 3 à 15 Mo ; 25 Mo laisse de la marge.
MAX_UPLOAD_BYTES = 25 * 1024 * 1024
# Pixels : c'est EUX qui coûtent de la mémoire au décodage (≈ 3 octets par pixel en RGB), pas
# les octets du fichier. 50 Mpx couvre les capteurs 48 Mpx des iPhone récents. Au-delà : refus,
# AVANT tout décodage (protection contre les « bombes de décompression »).
MAX_PIXELS = 50_000_000
# Formats reconnus par leur CONTENU (jamais par le nom ni le type annoncé par le navigateur).
# « JPEG » couvre aussi le MPO, JPEG « multi-images » produit par beaucoup de téléphones :
# Pillow l'ouvre par le même lecteur et le signale ensuite comme « MPO ».
ACCEPTED_FORMATS = ("JPEG", "PNG", "WEBP", "HEIF")
WEBP_QUALITY = 80

# Filet de Pillow lui-même, aligné sur notre borne (il lève une erreur au double de la valeur).
Image.MAX_IMAGE_PIXELS = MAX_PIXELS

# Un seul traitement d'image à la fois dans le processus : décoder une photo de 48 Mpx demande
# ~150 Mo ; deux envois simultanés ne doivent pas doubler le pic (la RAM est la ressource
# limitante du serveur). Le second attend que le premier ait fini.
_processing = threading.BoundedSemaphore(1)

# Jeton = 16 octets aléatoires en base64 « URL » → 22 caractères [A-Za-z0-9_-].
# Indépendant du moteur de base (survit à PostgreSQL) et impossible à deviner.
_TOKEN_BYTES = 16
_TOKEN_RE = re.compile(r"[A-Za-z0-9_-]{22}")


class MediaKind(StrEnum):
    """Famille d'images ; la valeur est le nom du sous-dossier."""

    RECIPE = "recipes"
    PROFILE = "profiles"


class Variant(StrEnum):
    """Déclinaison d'une même image ; la valeur entre dans le nom du fichier."""

    FULL = "full"
    THUMB = "thumb"


@dataclass(frozen=True)
class _Rendition:
    variant: Variant
    max_side: int  # côté le plus long, en pixels ; on n'agrandit jamais
    square: bool  # recadrage carré au centre (photos de profil, affichées dans un cercle)


# Du plus grand au plus petit : chaque déclinaison est calculée à partir de la précédente
# (moins de calcul et moins de mémoire que de repartir de l'original à chaque fois).
_RENDITIONS: dict[MediaKind, tuple[_Rendition, ...]] = {
    MediaKind.RECIPE: (
        _Rendition(Variant.FULL, 1600, square=False),
        _Rendition(Variant.THUMB, 480, square=False),
    ),
    MediaKind.PROFILE: (
        _Rendition(Variant.FULL, 512, square=True),
        _Rendition(Variant.THUMB, 128, square=True),
    ),
}


class MediaError(Exception):
    """Erreur métier liée à une image envoyée."""


class UnsupportedImage(MediaError):
    """Le fichier n'est pas une image d'un format accepté, ou il est illisible."""


class ImageTooLarge(MediaError):
    """L'image dépasse la borne en octets ou en pixels."""


# --- Chemins --------------------------------------------------------------------------------


def media_path(kind: MediaKind, token: str, variant: Variant = Variant.FULL) -> Path:
    """Chemin du fichier d'un jeton. SEUL endroit qui fabrique un chemin de média.

    Le jeton est revérifié ici, même s'il vient de notre propre base : un jeton abîmé
    (« ../../cooking.db ») ne doit jamais pouvoir désigner un fichier hors du dossier.
    """
    if not _TOKEN_RE.fullmatch(token):
        raise ValueError("Jeton de média invalide.")
    suffix = ".webp" if variant is Variant.FULL else f".{variant}.webp"
    return Path(settings.media_dir) / kind / f"{token}{suffix}"


def public_url(kind: MediaKind, token: str, variant: Variant = Variant.FULL) -> str:
    """Adresse sous laquelle Nginx sert le fichier (`/media/recipes/<jeton>.webp`).

    SEULES les images de recettes ont une adresse publique (décisions du 26/10 et M1) :
    une photo de profil ne se lit que par l'API, après contrôle du groupe (J3). Demander
    l'adresse publique d'une photo de profil est donc une erreur de programmation.
    """
    if kind is not MediaKind.RECIPE:
        raise ValueError("Seules les images de recettes ont une adresse publique.")
    return f"/media/{kind}/{media_path(kind, token, variant).name}"


def _new_token() -> str:
    return secrets.token_urlsafe(_TOKEN_BYTES)


# --- Traitement -----------------------------------------------------------------------------


def _decode(data: bytes, largest: int) -> Image.Image:
    """Contrôle les bornes, PUIS décode. Les contrôles coûteux viennent en dernier."""
    if len(data) > MAX_UPLOAD_BYTES:
        raise ImageTooLarge(f"Image trop lourde : {MAX_UPLOAD_BYTES // (1024 * 1024)} Mo au plus.")
    try:
        # Image.open ne lit que l'EN-TÊTE : format et dimensions, sans décoder les pixels.
        img = Image.open(io.BytesIO(data), formats=ACCEPTED_FORMATS)
    except Image.DecompressionBombError as e:
        raise ImageTooLarge("Image trop grande.") from e
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError) as e:
        raise UnsupportedImage(
            "Ce fichier n'est pas une image acceptée (JPEG, PNG, WebP ou HEIC)."
        ) from e

    if img.width * img.height > MAX_PIXELS:
        raise ImageTooLarge("Image trop grande : 50 mégapixels au plus.")

    # JPEG : le décodeur sait réduire l'image PENDANT la lecture (par 2, 4 ou 8), sans jamais
    # descendre sous la taille demandée. Une photo de 48 Mpx destinée à 1 600 px coûte alors
    # 4 fois moins de mémoire. (HEIC et PNG n'ont pas cette option.)
    if img.format in ("JPEG", "MPO"):
        img.draft(None, (largest, largest))
    try:
        img.load()  # le vrai décodage, ici seulement
    except Image.DecompressionBombError as e:
        raise ImageTooLarge("Image trop grande.") from e
    except (OSError, SyntaxError, ValueError) as e:  # fichier tronqué ou corrompu
        raise UnsupportedImage("Image illisible ou incomplète.") from e
    return img


def _normalize(img: Image.Image) -> tuple[Image.Image, bytes | None]:
    """Redresse l'image et la ramène à RGB / RGBA. Rend aussi le profil de couleurs à garder."""
    # 1. Rotation AVANT d'oublier l'EXIF : un téléphone tenu debout enregistre souvent l'image
    #    « couchée » avec une étiquette d'orientation. Sans cette ligne, photos de travers.
    #    `in_place` : pas de copie de l'image entière (une photo de 48 Mpx pèse ~150 Mo en
    #    mémoire ; chaque copie évitée compte).
    ImageOps.exif_transpose(img, in_place=True)

    # 2. Profil de couleurs (ICC) : les iPhone photographient en « Display P3 ». Sans son
    #    profil, une telle image paraîtrait terne. Il ne décrit que les couleurs (rien de
    #    personnel) : on le garde, mais seulement s'il s'applique à des pixels RVB (un profil
    #    CMJN deviendrait faux après conversion).
    icc = img.info.get("icc_profile") if img.mode in ("RGB", "RGBA") else None

    has_alpha = img.mode in ("RGBA", "LA", "PA") or (img.mode == "P" and "transparency" in img.info)
    target_mode = "RGBA" if has_alpha else "RGB"
    if img.mode == target_mode:  # cas courant : rien à convertir, donc rien à copier
        return img, icc
    try:
        img = img.convert(target_mode)
    except (OSError, ValueError) as e:  # mode de pixels exotique
        raise UnsupportedImage("Format de couleurs non pris en charge.") from e
    return img, icc


def _resize(img: Image.Image, rendition: _Rendition) -> Image.Image:
    """Recadre (carré au centre si demandé) et réduit, EN UNE SEULE OPÉRATION.

    Une seule opération = pas d'image intermédiaire de la taille de l'original en mémoire.
    On réduit, on n'agrandit jamais : une petite photo garde sa taille.
    """
    width, height = img.size
    if rendition.square:
        side = min(width, height)
        left, top = (width - side) // 2, (height - side) // 2
        box = (left, top, left + side, top + side)
    else:
        box = (0, 0, width, height)
    box_width, box_height = box[2] - box[0], box[3] - box[1]

    ratio = min(1.0, rendition.max_side / max(box_width, box_height))
    size = (max(1, round(box_width * ratio)), max(1, round(box_height * ratio)))
    if size == img.size:  # ni recadrage ni réduction : rien à faire
        return img
    # reducing_gap : réduit d'abord grossièrement (rapide, peu de mémoire), puis finement.
    return img.resize(size, Image.Resampling.LANCZOS, box=box, reducing_gap=3.0)


def _encode(img: Image.Image, icc: bytes | None) -> bytes:
    # On ne passe à l'encodeur que le profil de couleurs. L'encodeur WebP de Pillow n'écrit
    # aujourd'hui que ce qu'on lui passe ; vider `info` protège en plus d'un changement de
    # comportement d'une future version (ceinture et bretelles : aucun test ne peut le prouver).
    img.info = {}
    options: dict = {"quality": WEBP_QUALITY}
    if icc:
        options["icc_profile"] = icc
    buffer = io.BytesIO()
    img.save(buffer, "WEBP", **options)
    return buffer.getvalue()


def process_image(kind: MediaKind, data: bytes) -> dict[Variant, bytes]:
    """Octets envoyés → fichiers WebP prêts à écrire (une entrée par déclinaison).

    Fonction PURE (n'écrit rien) : testable sans disque. Un seul traitement à la fois.
    """
    renditions = _RENDITIONS[kind]
    with _processing:
        img = _decode(data, largest=renditions[0].max_side)
        img, icc = _normalize(img)
        files: dict[Variant, bytes] = {}
        current = img
        for rendition in renditions:
            current = _resize(current, rendition)
            files[rendition.variant] = _encode(current, icc)
        return files


# --- Écriture et suppression ----------------------------------------------------------------


def _atomic_write(path: Path, content: bytes) -> None:
    """Écrit dans un fichier temporaire puis le RENOMME : un lecteur (Nginx) voit soit
    l'ancien état, soit le fichier complet — jamais un fichier à moitié écrit."""
    tmp = path.with_name(f".{path.name}.tmp")
    tmp.write_bytes(content)
    os.replace(tmp, path)


def save_image(kind: MediaKind, data: bytes) -> str:
    """Traite l'image, écrit toutes ses déclinaisons, rend le NOUVEAU jeton.

    Un jeton neuf à chaque envoi (même pour remplacer une image) : une adresse ne désigne
    jamais deux contenus différents, ce qui permet aux caches de la garder longtemps.
    """
    files = process_image(kind, data)
    token = _new_token()
    media_path(kind, token).parent.mkdir(parents=True, exist_ok=True)
    written: list[Path] = []
    try:
        for variant, content in files.items():
            path = media_path(kind, token, variant)
            _atomic_write(path, content)
            written.append(path)
    except OSError:
        for path in written:  # pas de demi-image : tout ou rien
            path.unlink(missing_ok=True)
        raise
    return token


def delete_image(kind: MediaKind, token: str) -> None:
    """Supprime toutes les déclinaisons d'un jeton. Sans erreur si elles n'existent plus."""
    for variant in Variant:
        media_path(kind, token, variant).unlink(missing_ok=True)


def discard_image(kind: MediaKind, token: str) -> None:
    """Supprime les fichiers d'une image dont la base ne parle PLUS (après un commit).

    Un échec ici ne doit pas faire échouer la requête : la base est déjà dans le bon état,
    il ne reste qu'un fichier orphelin. On le signale dans le journal, sans plus.
    """
    try:
        delete_image(kind, token)
    except OSError:
        logger.warning("media.cleanup_failed", extra={"kind": str(kind), "token": token})
