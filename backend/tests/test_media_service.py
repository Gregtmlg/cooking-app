"""Socle média (T4d J1) : contrôle, ré-encodage, déclinaisons, écriture et suppression.

Les images de test sont fabriquées en mémoire par Pillow (aucun fichier à versionner), sauf
le HEIC : ni Pillow ni pi-heif ne savent en écrire. `SAMPLE_HEIC` (en bas du fichier) est un
HEIC de 64 × 48 px — moitié haute bleue, moitié basse rouge, avec une étiquette GPS —
fabriqué une fois avec pillow-heif (hors du projet), puis recopié ici en base64 : un fichier
binaire de test serait plus fragile à transporter qu'un texte.
"""

import base64
import io
from pathlib import Path

import pytest
from PIL import Image

from app.services import media_service
from app.services.media_service import (
    ImageTooLarge,
    MediaKind,
    UnsupportedImage,
    Variant,
    delete_image,
    media_path,
    process_image,
    save_image,
)

ORIENTATION = 0x0112  # étiquette EXIF « orientation »
GPS_INFO = 0x8825  # étiquette EXIF « position GPS »
MAKE = 0x010F  # étiquette EXIF « fabricant de l'appareil »


def _image_bytes(fmt="JPEG", size=(400, 300), color=(200, 40, 40), mode="RGB", **save_options):
    img = Image.new(mode, size, color)
    buffer = io.BytesIO()
    img.save(buffer, fmt, **save_options)
    return buffer.getvalue()


def _exif(orientation=None):
    exif = Image.Exif()
    exif[MAKE] = "AppareilEspion"
    exif[GPS_INFO] = {1: "N", 2: (48.0, 23.0, 0.0)}
    if orientation:
        exif[ORIENTATION] = orientation
    return exif


def _open(content: bytes) -> Image.Image:
    return Image.open(io.BytesIO(content))


# --- Ce qui sort : toujours du WebP, sans métadonnées ------------------------------------


def test_output_is_webp_without_metadata():
    data = _image_bytes(exif=_exif(), comment=b"commentaire personnel")
    files = process_image(MediaKind.RECIPE, data)

    assert set(files) == {Variant.FULL, Variant.THUMB}
    for content in files.values():
        out = _open(content)
        assert out.format == "WEBP"
        assert dict(out.getexif()) == {}  # ni GPS, ni appareil, ni rien
        assert b"AppareilEspion" not in content
        assert b"commentaire personnel" not in content


def test_orientation_is_applied_before_metadata_is_dropped():
    # Photo « couchée » 400 × 300 avec l'étiquette « tourner de 90° » (valeur 6) :
    # le résultat doit être DEBOUT (300 × 400), puisque l'étiquette, elle, disparaît.
    data = _image_bytes(size=(400, 300), exif=_exif(orientation=6))
    full = _open(process_image(MediaKind.RECIPE, data)[Variant.FULL])
    assert full.size == (300, 400)


def test_polyglot_payload_does_not_survive():
    # Un PNG valide suivi d'un script : un « polyglotte ». Seuls les pixels ressortent.
    data = _image_bytes("PNG") + b"<script>alert('xss')</script>"
    for content in process_image(MediaKind.RECIPE, data).values():
        assert b"<script>" not in content


def test_transparency_is_kept():
    data = _image_bytes("PNG", mode="RGBA", color=(0, 0, 0, 0))
    full = _open(process_image(MediaKind.RECIPE, data)[Variant.FULL])
    assert full.mode == "RGBA"
    assert full.getpixel((0, 0))[3] == 0


# --- Tailles ---------------------------------------------------------------------------------


def test_recipe_image_is_reduced_keeping_its_proportions():
    data = _image_bytes(size=(4000, 3000))
    files = process_image(MediaKind.RECIPE, data)
    assert _open(files[Variant.FULL]).size == (1600, 1200)
    assert _open(files[Variant.THUMB]).size == (480, 360)


def test_small_image_is_never_enlarged():
    data = _image_bytes(size=(300, 200))
    files = process_image(MediaKind.RECIPE, data)
    assert _open(files[Variant.FULL]).size == (300, 200)
    assert _open(files[Variant.THUMB]).size == (300, 200)


def test_profile_photo_is_a_centered_square():
    # 1 200 × 600 : moitié gauche rouge, moitié droite bleue. Le carré central (600 × 600)
    # garde du rouge à gauche et du bleu à droite ; il est ensuite réduit à 512.
    img = Image.new("RGB", (1200, 600), (220, 0, 0))
    img.paste((0, 0, 220), (600, 0, 1200, 600))
    buffer = io.BytesIO()
    img.save(buffer, "PNG")

    files = process_image(MediaKind.PROFILE, buffer.getvalue())
    full = _open(files[Variant.FULL]).convert("RGB")
    assert full.size == (512, 512)
    assert _open(files[Variant.THUMB]).size == (128, 128)
    red, _, blue = full.getpixel((10, 256))
    assert red > 150 and blue < 80
    red, _, blue = full.getpixel((500, 256))
    assert blue > 150 and red < 80


def test_small_profile_photo_is_cropped_but_not_enlarged():
    files = process_image(MediaKind.PROFILE, _image_bytes(size=(300, 200)))
    assert _open(files[Variant.FULL]).size == (200, 200)


# --- Formats acceptés ------------------------------------------------------------------------


@pytest.mark.parametrize(
    "data",
    [
        _image_bytes("JPEG"),
        _image_bytes("PNG"),
        _image_bytes("WEBP"),
        # JPEG « multi-images » (MPO), produit par beaucoup de téléphones.
        _image_bytes("MPO", save_all=True, append_images=[Image.new("RGB", (400, 300))]),
    ],
    ids=["jpeg", "png", "webp", "mpo"],
)
def test_accepted_formats(data):
    assert _open(process_image(MediaKind.RECIPE, data)[Variant.FULL]).format == "WEBP"


def test_heic_from_iphone_is_accepted_and_cleaned():
    data = SAMPLE_HEIC
    full = _open(process_image(MediaKind.RECIPE, data)[Variant.FULL])
    assert full.format == "WEBP"
    assert dict(full.getexif()) == {}
    # Les couleurs ont bien été décodées : un bloc bleu, un bloc rouge (compression tolérée).
    pixels = [full.convert("RGB").getpixel((x, y)) for x, y in [(2, 2), (2, full.height - 3)]]
    colors = {"bleu" if b > r else "rouge" for r, _, b in pixels}
    assert colors == {"bleu", "rouge"}


@pytest.mark.parametrize(
    "data",
    [
        b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
        b"%PDF-1.7 ceci n'est pas une image",
        b"",
        _image_bytes("GIF"),  # format d'image réel, mais pas dans la liste
        _image_bytes("JPEG")[:200],  # JPEG tronqué
    ],
    ids=["svg", "pdf", "vide", "gif", "jpeg-tronque"],
)
def test_refused_files(data):
    with pytest.raises(UnsupportedImage):
        process_image(MediaKind.RECIPE, data)


# --- Bornes -------------------------------------------------------------------------------------


def test_too_many_bytes_is_refused(monkeypatch):
    monkeypatch.setattr(media_service, "MAX_UPLOAD_BYTES", 1000)
    with pytest.raises(ImageTooLarge):
        process_image(MediaKind.RECIPE, _image_bytes(size=(800, 600)))


def test_too_many_pixels_is_refused_before_decoding(monkeypatch):
    data = _image_bytes(size=(200, 200))
    monkeypatch.setattr(media_service, "MAX_PIXELS", 100 * 100)
    decoded = []
    monkeypatch.setattr(Image.Image, "load", lambda self: decoded.append(self))
    with pytest.raises(ImageTooLarge):
        process_image(MediaKind.RECIPE, data)
    assert decoded == []  # refusé sur l'en-tête, aucun pixel décodé


# --- Écriture, jetons, suppression ----------------------------------------------------------


def test_save_writes_every_variant_under_a_random_token(media_dir):
    token = save_image(MediaKind.RECIPE, _image_bytes())

    assert len(token) == 22
    assert sorted(p.name for p in (media_dir / "recipes").iterdir()) == [
        f"{token}.thumb.webp",
        f"{token}.webp",
    ]  # et aucun fichier temporaire oublié
    assert media_path(MediaKind.RECIPE, token) == media_dir / "recipes" / f"{token}.webp"


def test_each_save_gets_a_new_token():
    data = _image_bytes()
    assert save_image(MediaKind.PROFILE, data) != save_image(MediaKind.PROFILE, data)


def test_refused_image_writes_nothing(media_dir):
    with pytest.raises(UnsupportedImage):
        save_image(MediaKind.RECIPE, b"pas une image")
    assert not (media_dir / "recipes").exists()


def test_failed_write_leaves_no_half_image(media_dir, monkeypatch):
    calls = []

    def failing_write(path, content):
        calls.append(path)
        if len(calls) == 2:
            raise OSError("disque plein")
        path.write_bytes(content)

    monkeypatch.setattr(media_service, "_atomic_write", failing_write)
    with pytest.raises(OSError):
        save_image(MediaKind.RECIPE, _image_bytes())
    assert list((media_dir / "recipes").iterdir()) == []


def test_delete_removes_every_variant_and_is_idempotent(media_dir):
    token = save_image(MediaKind.RECIPE, _image_bytes())
    delete_image(MediaKind.RECIPE, token)
    assert list((media_dir / "recipes").iterdir()) == []
    delete_image(MediaKind.RECIPE, token)  # déjà supprimé : pas d'erreur


@pytest.mark.parametrize("token", ["../../cooking", "a" * 21, "a" * 23, "abc/def" + "x" * 15])
def test_malformed_token_never_becomes_a_path(token):
    with pytest.raises(ValueError):
        media_path(MediaKind.RECIPE, token)
    with pytest.raises(ValueError):
        delete_image(MediaKind.RECIPE, token)


def test_tests_never_touch_the_real_media_folder(media_dir):
    # Filet de la fixture autouse : le dossier configuré est bien le dossier temporaire.
    assert Path(media_service.settings.media_dir) == media_dir


# 747 octets, cf. docstring du module.
SAMPLE_HEIC = base64.b64decode(
    "AAAAHGZ0eXBoZWljAAAAAG1pZjFoZWljbWlhZgAAAb5tZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAA"
    "AAAAAAAAAAAAADRpbG9jAAAAAERAAAIAAQAAAAAB4gABAAAAAAAAAKMAAgAAAAAChQABAAAAAAAAAGYAAAA4aWlu"
    "ZgAAAAAAAgAAABVpbmZlAgAAAAABAABodmMxAAAAABVpbmZlAgAAAQACAABFeGlmAAAAAA5waXRtAAAAAAABAAAA"
    "/WlwcnAAAADdaXBjbwAAAHZodmNDAQNwAAAAkAAAAAAAHvAA/P34+AAADwNgAAEAGEABDAH//wNwAAADAJAAAAMA"
    "AAMAHroCQGEAAQAqQgEBA3AAAAMAkAAAAwAAAwAeoCCBBZbq5Ka5uAhoMCAAAAMDIAAAAwAhYgABAAZEAcFzwIkA"
    "AAATY29scm5jbHgAAQANAAaAAAAAFGlzcGUAAAAAAAAAQAAAAEAAAAAoY2xhcAAAAEAAAAABAAAAMAAAAAEAAAAA"
    "AAAAAv////AAAAACAAAAEHBpeGkAAAAAAwgICAAAABhpcG1hAAAAAAAAAAEAAQWBAgMFhAAAABppcmVmAAAAAAAA"
    "AA5jZHNjAAIAAQABAAABEW1kYXQAAACfKAGvBjjj573tt/aYf+R/Ikf/+uconRW/GlY2XXion//k3Rb/exhLvC0L"
    "3hmWQu2bkru+/4+fOAI68K0KkSfZlXx3mq9T8Wg8HUSzJB0OCm4UhNsl92pDTNmTgk1qNBoXmH56cdKyxtfNqrv/"
    "NmcKptAydGB6GiVXXmSzTWXJLo4GwUhTgwfyIhoCB+hhQqOvYzbwkax3e9K3H28LNqWnAAAABkV4aWYAAE1NACoA"
    "AAAIAAIBEgADAAAAAQAGAACIJQAEAAAAAQAAACYAAAAAAAIAAQACAAAAAk4AAAAAAgAFAAAAAwAAAEQAAAAAAAAA"
    "MAAAAAEAAAAXAAAAAQAAAAAAAAAB"
)
