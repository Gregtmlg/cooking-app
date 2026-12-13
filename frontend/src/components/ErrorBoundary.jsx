// src/components/ErrorBoundary.jsx
// Filet de sécurité React (relooking R4a, 13/12/2026). Sans lui, une erreur pendant
// l'affichage (par exemple une réponse du serveur incomplète) démonte TOUTE l'application :
// page blanche. Avec lui, seul le contenu enveloppé est remplacé par un message.
//
// React n'offre ce mécanisme qu'aux composants CLASSE (getDerivedStateFromError) : c'est
// la seule classe du projet. Il n'attrape que les erreurs d'AFFICHAGE ; une requête qui
// échoue dans un gestionnaire ou un effet reste traitée par la page (message d'erreur).
//
// Deux emplacements :
//   - dans Layout, autour du contenu de la page, avec key = l'adresse : l'en-tête reste
//     utilisable, et changer de page repart d'un filet neuf (l'erreur ne « colle » pas) ;
//   - dans main.jsx, autour de toute l'application (pages sans en-tête : connexion,
//     accueil…). Le message n'utilise donc pas <Link> : il doit marcher hors du routeur.

import { Component } from 'react'
import { ROUTES } from '../routes'
import styles from './ErrorBoundary.module.css'

export default class ErrorBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error, info) {
    // Gardé dans la console du navigateur pour comprendre ce qui s'est passé.
    console.error('Erreur d’affichage attrapée :', error, info?.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children

    return (
      <div className={styles.box} role="alert">
        <h2 className={styles.title}>Cette page a rencontré un problème</h2>
        <p>Recharger la page suffit le plus souvent. Si le problème revient, prévenez l’administrateur.</p>
        <div className={styles.actions}>
          <button type="button" className={styles.reload} onClick={() => window.location.reload()}>
            Recharger la page
          </button>
          <a className={styles.home} href={ROUTES.home}>
            Revenir à l’accueil
          </a>
        </div>
      </div>
    )
  }
}
