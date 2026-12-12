# deploy/ — ce qui tourne sur le serveur, hors des conteneurs

Fichiers **versionnés ici** et **recopiés** sur le serveur (principe 7 : jamais édités sur place).
Le serveur n'a pas de clone Git : on télécharge depuis GitHub (`raw.githubusercontent.com`, branche
`main`) sous un **autre nom**, on compare, puis on met en place.

| Fichier | Sur le serveur | Rôle |
|---|---|---|
| `cooking-deploy.service` / `.timer` | `/etc/systemd/system/` | Toutes les 2 min : tire les nouvelles images validées par la CI (`deploy.sh`) |
| `backup.sh` | `/srv/apps/cooking/backup.sh` (`755`) | Sauvegarde **base + fichiers** (`media/`, `themes/`) vers `/srv/backups/cooking/` |
| `cooking-backup.service` / `.timer` | `/etc/systemd/system/` | Lance `backup.sh` chaque nuit à 4 h 30 (heure de Paris) |

## Sauvegardes

Chaque exécution produit une **paire** au même suffixe de date (l'heure s'ajoute si on relance le
même jour) :

```
/srv/backups/cooking/
  cooking.db.bak-AAAA-MM-JJ           copie cohérente de la base (API SQLite) + integrity_check
  cooking-files.bak-AAAA-MM-JJ.tar    media/ et themes/, sans compression
```

Le script vérifie que **chaque jeton** de la base sauvegardée a ses deux fichiers dans l'archive,
puis ne garde que les **2** paires les plus récentes (suppression par nom exact, journalisée). En
cas d'échec, rien n'est supprimé. Journal : `journalctl -u cooking-backup` (lancement par le
minuteur) ou `journalctl -t cooking-backup` (lancement à la main).

⚠️ Ces sauvegardes sont sur le **même disque** que la prod : elles protègent d'une erreur ou d'une
base abîmée, pas d'une panne de disque. D'où la copie sur le PC.

### À la main (avant une migration, par exemple)

```bash
sudo systemctl start cooking-backup.service
journalctl -u cooking-backup -n 20 --no-pager
```

### Copie hors du serveur, depuis le PC (PowerShell)

La dernière ligne du journal donne la commande exacte, par exemple :

```powershell
scp tmlg-server:/srv/backups/cooking/cooking.db.bak-2026-12-12 tmlg-server:/srv/backups/cooking/cooking-files.bak-2026-12-12.tar D:\Sauvegardes\cooking\
```

C'est le **PC qui va chercher** : le serveur n'a aucun accès au PC. Garder **4** paires sur le PC et
supprimer les plus anciennes par leur nom. ⚠️ Ce dossier contient les photos de la famille et la
base : **hors de tout dépôt Git**, sur un disque chiffré si possible.

### Exercice de restauration (sans toucher à la prod)

Une sauvegarde jamais restaurée est une hypothèse. Dans un dossier temporaire :

```bash
D=$(mktemp -d)
sudo tar -C "$D" -xf /srv/backups/cooking/cooking-files.bak-AAAA-MM-JJ.tar
sudo ls -R "$D" | head -20
python3 -c "import sqlite3; db = sqlite3.connect('file:/srv/backups/cooking/cooking.db.bak-AAAA-MM-JJ?mode=ro', uri=True); print(db.execute('SELECT count(*) FROM recipes').fetchone()[0], 'recettes')"
sudo rm -r -- "$D"
```

### Restauration réelle

À faire au calme, une commande à la fois. `AAAA-MM-JJ` = la sauvegarde choisie ; `JOUR` = la date
du jour (pour mettre l'état actuel **de côté**, jamais l'effacer).

```bash
cd /srv/apps/cooking
docker compose stop backend                       # plus aucune écriture
sudo mv /srv/data/cooking/cooking.db /srv/data/cooking/cooking.db.avant-restauration-JOUR
sudo mv /srv/data/cooking/media /srv/data/cooking/media.avant-restauration-JOUR
sudo cp /srv/backups/cooking/cooking.db.bak-AAAA-MM-JJ /srv/data/cooking/cooking.db
sudo chown --reference=/srv/data/cooking/cooking.db.avant-restauration-JOUR /srv/data/cooking/cooking.db
sudo chmod --reference=/srv/data/cooking/cooking.db.avant-restauration-JOUR /srv/data/cooking/cooking.db
sudo tar -C /srv/data/cooking -xf /srv/backups/cooking/cooking-files.bak-AAAA-MM-JJ.tar media
docker compose start backend                      # start.sh rejoue les migrations manquantes
```

Puis vérifier le site (connexion, une recette avec image, une photo de profil). `themes/` ne se
restaure que s'il a été perdu (ajouter `themes` à la fin de la commande `tar`, après l'avoir mis de
côté de la même façon). Une fois la restauration validée, supprimer les copies
`*.avant-restauration-JOUR` par leur nom exact.

### Installation sur le serveur (une fois)

```bash
cd /srv/apps/cooking
sudo curl -fsSL https://raw.githubusercontent.com/Gregtmlg/cooking-app/main/deploy/backup.sh -o backup.sh
sudo chmod 755 backup.sh
sudo curl -fsSL https://raw.githubusercontent.com/Gregtmlg/cooking-app/main/deploy/cooking-backup.service -o /etc/systemd/system/cooking-backup.service
sudo curl -fsSL https://raw.githubusercontent.com/Gregtmlg/cooking-app/main/deploy/cooking-backup.timer -o /etc/systemd/system/cooking-backup.timer
sudo systemctl daemon-reload
sudo systemctl start cooking-backup.service       # première sauvegarde, à la main
journalctl -u cooking-backup -n 20 --no-pager
sudo systemctl enable --now cooking-backup.timer  # ensuite seulement, le minuteur
systemctl list-timers cooking-backup.timer
```
