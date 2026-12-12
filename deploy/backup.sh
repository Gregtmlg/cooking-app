#!/usr/bin/env bash
# deploy/backup.sh — sauvegarde de cooking-app : la base ET les fichiers, ensemble.
#
# Clôture de T4d (décisions S1–S7 du 12/12/2026). Recopié sur le serveur dans
# /srv/apps/cooking/backup.sh (principe 7 : versionné ici, jamais édité sur place),
# lancé chaque nuit par cooking-backup.timer, ou à la main avant une migration :
#     sudo systemctl start cooking-backup.service     (puis journalctl -u cooking-backup)
#
# Ce que fait une exécution, dans l'ordre — on n'avance que si l'étape précédente a réussi :
#   1. copie COHÉRENTE de la base par l'API de sauvegarde de SQLite (jamais un `cp` à chaud)
#      + PRAGMA integrity_check ;
#   2. archive des fichiers (media/ et themes/) en un seul .tar, sans compression (le WebP
#      l'est déjà) — S1, S2 ;
#   3. VÉRIFICATION : chaque jeton cité par la base sauvegardée a ses deux fichiers dans
#      l'archive. Sinon : échec, et rien n'est supprimé ;
#   4. les deux fichiers prennent leur nom définitif (même suffixe de date), propriété de
#      l'admin en 640 : le PC peut les rapatrier par scp sans sudo (S5, S6) ;
#   5. rotation : on garde les KEEP sauvegardes les plus récentes. Les autres sont
#      supprimées par leur NOM EXACT, calculé, une par une, journalisées (S7) ;
#   6. la commande PowerShell à lancer depuis le PC pour en garder une copie hors du serveur.
#
# Pourquoi les deux ensemble : la base ne contient que des JETONS ; une base restaurée
# sans ses fichiers affiche des images manquantes. Ils forment un seul état.
#
# Hors de /srv/data/cooking (S5) : ce dossier est monté dans le conteneur backend ;
# l'application ne doit ni voir ni pouvoir modifier ses sauvegardes.
#
# Limite assumée : la base et l'archive ne sont pas copiées au même instant (quelques
# secondes d'écart). Une image remplacée entre les deux laisserait un jeton sans fichier :
# l'étape 3 le détecte et fait échouer la sauvegarde — la suivante sera bonne.
#
# Restauration : voir deploy/README.md.

set -euo pipefail
umask 077

DATA_DIR="${COOKING_DATA_DIR:-/srv/data/cooking}"
DB_FILE="${COOKING_DB_FILE:-$DATA_DIR/cooking.db}"
BACKUP_DIR="${COOKING_BACKUP_DIR:-/srv/backups/cooking}"
OWNER="${COOKING_BACKUP_OWNER:-gregtmlg}"
KEEP="${COOKING_BACKUP_KEEP:-2}"
# shellcheck disable=SC1003  # chemin Windows : l'antislash final est voulu
PC_DEST='D:\Sauvegardes\cooking\'
SSH_HOST='tmlg-server'

# Sous systemd, la sortie standard va déjà dans le journal ; à la main, on l'y envoie
# aussi (logger) pour garder une trace de chaque sauvegarde, quel que soit le lanceur.
log() {
    echo "$*"
    if [[ -z "${INVOCATION_ID:-}" ]]; then
        logger -t cooking-backup -- "$*" 2>/dev/null || true
    fi
}
fail() {
    log "ÉCHEC : $*"
    exit 1
}

[[ $EUID -eq 0 ]] || fail "à lancer en root (sudo) : les données appartiennent à root."
[[ -f "$DB_FILE" ]] || fail "base introuvable : $DB_FILE (/srv est-il monté ?)"
[[ -d "$DATA_DIR/media" ]] || fail "dossier introuvable : $DATA_DIR/media"
[[ "$KEEP" =~ ^[1-9][0-9]*$ ]] || fail "KEEP doit être un entier ≥ 1 (reçu : $KEEP)"
id "$OWNER" >/dev/null 2>&1 || fail "utilisateur inconnu : $OWNER"

install -d -m 750 -o "$OWNER" -g "$OWNER" "$BACKUP_DIR"

# --- Nom du jour : un seul suffixe pour la paire ; l'heure s'ajoute en cas de doublon ---
STAMP="$(date +%F)"
if [[ -e "$BACKUP_DIR/cooking.db.bak-$STAMP" || -e "$BACKUP_DIR/cooking-files.bak-$STAMP.tar" ]]; then
    STAMP="$(date +%F-%H%M)"
fi
DB_OUT="$BACKUP_DIR/cooking.db.bak-$STAMP"
TAR_OUT="$BACKUP_DIR/cooking-files.bak-$STAMP.tar"
[[ ! -e "$DB_OUT" && ! -e "$TAR_OUT" ]] || fail "une sauvegarde $STAMP existe déjà ; réessayer dans une minute."

# Les fichiers en cours d'écriture portent un nom temporaire : un échec ne laisse jamais
# un fichier au nom définitif à moitié écrit (même idée que media_service, T4d J1).
DB_TMP="$DB_OUT.partial"
TAR_TMP="$TAR_OUT.partial"
cleanup() { rm -f -- "$DB_TMP" "$TAR_TMP"; }
trap cleanup EXIT

log "sauvegarde $STAMP : début (base $DB_FILE, fichiers $DATA_DIR)"

# --- 1. Base : API de sauvegarde de SQLite + contrôle d'intégrité ---
python3 - "$DB_FILE" "$DB_TMP" <<'PY' || fail "copie de la base"
import sqlite3, sys
src, dst = sys.argv[1], sys.argv[2]
with sqlite3.connect(f"file:{src}?mode=ro", uri=True) as s, sqlite3.connect(dst) as d:
    s.backup(d)
check = sqlite3.connect(dst).execute("PRAGMA integrity_check").fetchone()[0]
if check != "ok":
    sys.exit(f"integrity_check : {check}")
PY
log "base copiée, integrity_check = ok"

# --- 2. Fichiers : une archive pour media/ et themes/ (S2) ---
DIRS=(media)
[[ -d "$DATA_DIR/themes" ]] && DIRS+=(themes)
set +e
tar -C "$DATA_DIR" -cf "$TAR_TMP" -- "${DIRS[@]}"
rc=$?
set -e
# GNU tar : 1 = « un dossier a changé pendant la lecture » (un envoi au même moment) ;
# l'étape 3 dira si l'état sauvegardé est cohérent. 2 ou plus = vraie erreur.
(( rc <= 1 )) || fail "archive des fichiers (tar, code $rc)"
(( rc == 0 )) || log "attention : un dossier a changé pendant l'archivage (vérification à suivre)"
log "fichiers archivés : ${DIRS[*]}"

# --- 3. Cohérence : chaque jeton de la base sauvegardée a ses fichiers dans l'archive ---
python3 - "$DB_TMP" "$TAR_TMP" <<'PY' || fail "vérification de cohérence"
import sqlite3, sys, tarfile
db_path, tar_path = sys.argv[1], sys.argv[2]
db = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
tokens = {
    "recipes": [r[0] for r in db.execute("SELECT image_token FROM recipes WHERE image_token IS NOT NULL")],
    "profiles": [r[0] for r in db.execute("SELECT photo_token FROM profiles WHERE photo_token IS NOT NULL")],
}
with tarfile.open(tar_path) as tar:
    files = [m for m in tar.getmembers() if m.isfile()]
members = {m.name for m in files}
size = sum(m.size for m in files)
expected = {
    f"media/{kind}/{token}{suffix}"
    for kind, kind_tokens in tokens.items()
    for token in kind_tokens
    for suffix in (".webp", ".thumb.webp")
}
missing = sorted(expected - members)
media_files = {m for m in members if m.startswith(("media/recipes/", "media/profiles/"))}
orphans = len(media_files - expected)
human = f"{size / 1_048_576:.1f} Mio" if size >= 1_048_576 else f"{size / 1024:.0f} Kio"
print(
    f"cohérence : {len(tokens['recipes'])} image(s) de recette, {len(tokens['profiles'])} photo(s) "
    f"de profil, {len(members)} fichier(s) dans l'archive ({human}), "
    f"{orphans} fichier(s) orphelin(s)"
)
if missing:
    for name in missing:
        print(f"  manquant : {name}")
    sys.exit(f"{len(missing)} fichier(s) cité(s) par la base absent(s) de l'archive")
PY

# --- 4. Noms définitifs, propriété de l'admin (scp depuis le PC sans sudo) ---
chown "$OWNER:$OWNER" -- "$DB_TMP" "$TAR_TMP"
chmod 640 -- "$DB_TMP" "$TAR_TMP"
mv -- "$DB_TMP" "$DB_OUT"
mv -- "$TAR_TMP" "$TAR_OUT"
log "sauvegarde $STAMP : terminée ($(basename "$DB_OUT"), $(basename "$TAR_OUT"))"

# --- 5. Rotation : garder les KEEP plus récentes, supprimer les autres par nom exact ---
# On LISTE les sauvegardes existantes ; on ne supprime que des chemins reconstruits à partir
# d'un suffixe validé (date, ou date-heure) — jamais un motif passé à rm.
declare -A stamps=()
shopt -s nullglob
for path in "$BACKUP_DIR"/cooking.db.bak-* "$BACKUP_DIR"/cooking-files.bak-*.tar; do
    name="$(basename "$path")"
    name="${name#cooking.db.bak-}"
    name="${name#cooking-files.bak-}"
    name="${name%.tar}"
    [[ "$name" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}(-[0-9]{4})?$ ]] && stamps["$name"]=1
done
shopt -u nullglob
mapfile -t sorted < <(printf '%s\n' "${!stamps[@]}" | sort -r)
for old in "${sorted[@]:$KEEP}"; do
    for target in "$BACKUP_DIR/cooking.db.bak-$old" "$BACKUP_DIR/cooking-files.bak-$old.tar"; do
        if [[ -e "$target" ]]; then
            rm -f -- "$target"
            log "rotation : supprimé $(basename "$target")"
        fi
    done
done
log "conservées : ${sorted[*]:0:$KEEP}"

# --- 6. Copie hors du serveur : depuis le PC (S6) ---
echo
echo "Pour une copie hors du serveur, depuis le PC (PowerShell) :"
echo "  scp ${SSH_HOST}:${DB_OUT} ${SSH_HOST}:${TAR_OUT} ${PC_DEST}"
