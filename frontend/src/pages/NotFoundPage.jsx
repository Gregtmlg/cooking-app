// src/pages/NotFoundPage.jsx
// Page d'une adresse inconnue (route « * » de App.jsx). Sans en-tête : elle est la même
// pour tout le monde, connecté ou non. React Router choisit « * » en DERNIER : elle
// n'intercepte jamais une vraie page.

import NotFound from '../components/NotFound'
import styles from './NotFoundPage.module.css'

export default function NotFoundPage() {
  return (
    <main className={styles.page}>
      <NotFound headingLevel={1} />
    </main>
  )
}
