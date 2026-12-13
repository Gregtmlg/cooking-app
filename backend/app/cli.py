import typer

from app.db.session import SessionLocal
from app.services.account_service import (
    AccountServiceError,
    add_profile,
    create_account,
    deactivate_account,
    deactivate_profile,
    find_account,
    purge_account,
    purge_profile,
    reactivate_profile,
    reset_password,
)
from app.services.group_service import (
    GroupServiceError,
    add_profile_to_group,
    create_group,
    remove_profile_from_group,
)
from app.services.inventory_service import get_inventory
from app.services.profile_service import ProfileServiceError, find_profile
from app.services.system_service import SystemAccountProtected

cli = typer.Typer(
    help="Administration de cooking-app (comptes et profils).",
)


@cli.command("create-account")
def create_account_cmd(
    username: str = typer.Option(..., help="Identifiant de connexion (unique)."),
    group: str | None = typer.Option(
        None, help="Slug du groupe (famille, chuteam…). Omis : utilisateur sans groupe."
    ),
    password: str = typer.Option(
        ...,
        prompt=True,
        confirmation_prompt=True,
        hide_input=True,
        help="Mot de passe provisoire (l'utilisateur devra le changer).",
    ),
    display_name: str = typer.Option(None, help="Nom affiché du 1er profil (défaut : username)."),
    admin: bool = typer.Option(False, "--admin", help="Fait de ce compte un administrateur."),
):
    """Crée un compte + son premier profil (rattaché à un groupe ou sans groupe)."""

    db = SessionLocal()
    try:
        account = create_account(
            db,
            username=username,
            password=password,
            group_slug=group,
            display_name=display_name,
            is_admin=admin,
        )
        profile = account.profiles[0]
        group_label = f"groupe « {group} »" if group else "sans groupe"
        typer.secho(
            f"✓ Compte « {account.username} » créé "
            f"(profil « {profile.display_name} », {group_label}"
            f"{', admin' if admin else ''}). "
            f"Changement de mot de passe requis à la 1re connexion.",
            fg=typer.colors.GREEN,
        )

    except (AccountServiceError, GroupServiceError, SystemAccountProtected) as e:
        typer.secho(f"✗ {e}", fg=typer.colors.RED)
        raise typer.Exit(code=1) from None

    finally:
        db.close()


@cli.command("reset-password")
def reset_password_cmd(
    username: str = typer.Option(..., help="Identifiant du compte à réinitialiser."),
    password: str = typer.Option(
        ...,
        prompt=True,
        confirmation_prompt=True,
        hide_input=True,
        help="Nouveau mot de passe provisoire.",
    ),
):
    """Réinitialise le mot de passe d'un compte et révoque ses sessions.

    Compte mono-profil : mot de passe provisoire (changement forcé à la connexion).
    Compte partagé (multi-profils, désactivés compris) : mot de passe définitif.
    """
    db = SessionLocal()
    try:
        account = reset_password(db, username=username, new_password=password)
        suite = (
            "Changement de mot de passe requis à la prochaine connexion."
            if account.must_change_password
            else "Compte partagé (multi-profils) : ce mot de passe est définitif."
        )
        typer.secho(
            f"✓ Mot de passe du compte « {account.username} » réinitialisé. {suite}",
            fg=typer.colors.GREEN,
        )
    except (AccountServiceError, SystemAccountProtected) as e:
        typer.secho(f"✗ {e}", fg=typer.colors.RED)
        raise typer.Exit(code=1) from None
    finally:
        db.close()


@cli.command("create-group")
def create_group_cmd(
    name: str = typer.Option(..., help="Nom affiché du groupe (l'identifiant en est dérivé)."),
):
    """Crée un groupe sans thème (même service que le back-office web)."""
    db = SessionLocal()
    try:
        group = create_group(db, name)
        typer.secho(
            f"✓ Groupe « {group.name} » créé (identifiant « {group.slug} »).",
            fg=typer.colors.GREEN,
        )
    except GroupServiceError as e:
        typer.secho(f"✗ {e}", fg=typer.colors.RED)
        raise typer.Exit(code=1) from None
    finally:
        db.close()


@cli.command("add-to-group")
def add_to_group_cmd(
    username: str = typer.Option(..., help="Identifiant du compte à ajouter au groupe."),
    group: str = typer.Option(..., help="Slug du groupe (famille, chuteam ...)."),
    profile: str | None = typer.Option(
        None, help="Nom affiché du profil (facultatif si le compte n'a qu'un profil)."
    ),
):
    """Ajoute un profil à un groupe"""

    db = SessionLocal()
    try:
        target = find_profile(db, username=username, display_name=profile)
        add_profile_to_group(db, profile=target, group_slug=group)
        typer.secho(
            f"✓ Profil « {target.display_name} » ajouté au groupe « {group} ».",
            fg=typer.colors.GREEN,
        )

    except (ProfileServiceError, GroupServiceError, SystemAccountProtected) as e:
        typer.secho(f"✗ {e}", fg=typer.colors.RED)
        raise typer.Exit(code=1) from None

    finally:
        db.close()


@cli.command("remove-from-group")
def remove_from_group_cmd(
    username: str = typer.Option(..., help="Identifiant du compte à retirer du groupe."),
    group: str = typer.Option(..., help="Slug du groupe (famille, chuteam ...)."),
    profile: str | None = typer.Option(
        None, help="Nom affiché du profil (facultatif si le compte n'a qu'un profil)."
    ),
):
    """Retire un profil d'un groupe"""

    db = SessionLocal()
    try:
        target = find_profile(db, username=username, display_name=profile)
        remove_profile_from_group(db, profile=target, group_slug=group)
        typer.secho(
            f"✓ Profil « {target.display_name} » retiré du groupe « {group} ».",
            fg=typer.colors.GREEN,
        )

    except (ProfileServiceError, GroupServiceError, SystemAccountProtected) as e:
        typer.secho(f"✗ {e}", fg=typer.colors.RED)
        raise typer.Exit(code=1) from None

    finally:
        db.close()


@cli.command("inventory")
def inventory_cmd():
    """Affiche comptes, profils, groupes, thèmes et sessions actives (lecture seule)."""
    db = SessionLocal()
    try:
        inv = get_inventory(db)
    finally:
        db.close()

    typer.secho("Comptes", bold=True)
    for a in inv.accounts:
        flags = [
            label
            for label, on in (("admin", a.is_admin), ("mdp provisoire", a.must_change_password))
            if on
        ]
        suffix = f" [{', '.join(flags)}]" if flags else ""
        state = " [SYSTÈME]" if a.is_system else ("" if a.is_active else " [INACTIF]")
        typer.echo(
            f"  #{a.id} {a.username}{suffix}{state} — {a.active_sessions} session(s) active(s)"
        )
        for p in a.profiles:
            groups = ", ".join(p.groups) or "sans groupe"
            off = f" — désactivé le {p.deactivated_at:%d/%m/%Y}" if p.deactivated_at else ""
            typer.echo(
                f"      · {p.display_name} (#{p.id}) — {groups} — "
                f"thème : {p.theme or 'neutre'}{off}"
            )

    typer.secho("Groupes", bold=True)
    for g in inv.groups:
        typer.echo(f"  {g.slug} ({g.name}) — {g.members} membre(s)")


@cli.command("add-profile")
def add_profile_cmd(
    username: str = typer.Option(..., help="Identifiant du compte qui reçoit le profil."),
    display_name: str = typer.Option(..., help="Nom affiché du nouveau profil."),
    group: str | None = typer.Option(None, help="Slug du groupe. Omis : profil sans groupe."),
):
    """Ajoute un profil à un compte existant (refusé si mot de passe encore provisoire)."""
    db = SessionLocal()
    try:
        profile = add_profile(db, username=username, display_name=display_name, group_slug=group)
        group_label = f"groupe « {group} »" if group else "sans groupe"
        typer.secho(
            f"✓ Profil « {profile.display_name} » ajouté au compte "
            f"« {profile.account.username} » ({group_label}).",
            fg=typer.colors.GREEN,
        )
    except (AccountServiceError, GroupServiceError, SystemAccountProtected) as e:
        typer.secho(f"✗ {e}", fg=typer.colors.RED)
        raise typer.Exit(code=1) from None
    finally:
        db.close()


@cli.command("deactivate-profile")
def deactivate_profile_cmd(
    username: str = typer.Option(..., help="Identifiant du compte."),
    profile: str | None = typer.Option(
        None, help="Nom affiché du profil (facultatif si le compte n'a qu'un profil)."
    ),
):
    """Désactive un profil (réversible). Le dernier profil actif emporte le compte."""
    db = SessionLocal()
    try:
        target = find_profile(db, username=username, display_name=profile)
        deactivate_profile(db, target)  # actor=None : pas de « soi-même » en CLI
        suite = "" if target.account.is_active else " Plus aucun profil actif : compte inactif."
        typer.secho(f"✓ Profil « {target.display_name} » désactivé.{suite}", fg=typer.colors.GREEN)
    except (ProfileServiceError, AccountServiceError, SystemAccountProtected) as e:
        typer.secho(f"✗ {e}", fg=typer.colors.RED)
        raise typer.Exit(code=1) from None
    finally:
        db.close()


@cli.command("reactivate-profile")
def reactivate_profile_cmd(
    username: str = typer.Option(..., help="Identifiant du compte."),
    profile: str | None = typer.Option(
        None, help="Nom affiché du profil (facultatif si le compte n'a qu'un profil)."
    ),
):
    """Réactive un profil désactivé (et donc son compte s'il était inactif)."""
    db = SessionLocal()
    try:
        target = find_profile(db, username=username, display_name=profile)
        reactivate_profile(db, target)
        typer.secho(f"✓ Profil « {target.display_name} » réactivé.", fg=typer.colors.GREEN)
    except (ProfileServiceError, AccountServiceError, SystemAccountProtected) as e:
        typer.secho(f"✗ {e}", fg=typer.colors.RED)
        raise typer.Exit(code=1) from None
    finally:
        db.close()


@cli.command("deactivate-account")
def deactivate_account_cmd(
    username: str = typer.Option(..., help="Identifiant du compte à désactiver."),
):
    """Désactive tous les profils actifs d'un compte (raccourci, réversible profil par profil)."""
    db = SessionLocal()
    try:
        target = find_account(db, username)
        names = [p.display_name for p in target.active_profiles]
        deactivate_account(db, target)
        typer.secho(
            f"✓ Compte « {target.username} » désactivé (profils : {', '.join(names)}).",
            fg=typer.colors.GREEN,
        )
    except (ProfileServiceError, AccountServiceError, SystemAccountProtected) as e:
        typer.secho(f"✗ {e}", fg=typer.colors.RED)
        raise typer.Exit(code=1) from None
    finally:
        db.close()


@cli.command("purge-profile")
def purge_profile_cmd(
    username: str = typer.Option(..., help="Identifiant du compte."),
    profile: str | None = typer.Option(
        None, help="Nom affiché du profil (facultatif si le compte n'a qu'un profil)."
    ),
    confirm: str = typer.Option(
        ..., prompt="IRRÉVERSIBLE — retapez le nom exact du profil pour confirmer"
    ),
):
    """PURGE un profil déjà désactivé : ses recettes passent à « Système », il est supprimé."""
    db = SessionLocal()
    try:
        target = find_profile(db, username=username, display_name=profile)
        result = purge_profile(db, target, confirm)
        suite = " Compte supprimé (plus aucun profil)." if result.account_deleted else ""
        typer.secho(
            f"✓ Profil purgé ; {result.recipes_reassigned} recette(s) attribuée(s) à "
            f"« Système ».{suite}",
            fg=typer.colors.GREEN,
        )
    except (ProfileServiceError, AccountServiceError, SystemAccountProtected) as e:
        typer.secho(f"✗ {e}", fg=typer.colors.RED)
        raise typer.Exit(code=1) from None
    finally:
        db.close()


@cli.command("purge-account")
def purge_account_cmd(
    username: str = typer.Option(..., help="Identifiant du compte à purger."),
    confirm: str = typer.Option(
        ..., prompt="IRRÉVERSIBLE — retapez l'identifiant exact du compte pour confirmer"
    ),
):
    """PURGE un compte inactif et tous ses profils ; l'identifiant redevient libre."""
    db = SessionLocal()
    try:
        target = find_account(db, username)
        result = purge_account(db, target, confirm)
        typer.secho(
            f"✓ Compte purgé ({len(result.profile_ids)} profil(s)) ; "
            f"{result.recipes_reassigned} recette(s) attribuée(s) à « Système ».",
            fg=typer.colors.GREEN,
        )
    except (AccountServiceError, SystemAccountProtected) as e:
        typer.secho(f"✗ {e}", fg=typer.colors.RED)
        raise typer.Exit(code=1) from None
    finally:
        db.close()


if __name__ == "__main__":
    cli()
