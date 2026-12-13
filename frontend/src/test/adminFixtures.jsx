// src/test/adminFixtures.jsx
// Pour les tests de l'administration (R4c) : un inventaire factice qui couvre les états
// utiles, et l'administration montée comme dans App.jsx (une page, des onglets-routes).
//
// L'inventaire ressemble à ce que renvoie le serveur (GET /admin/inventory). Ses cas :
//   - Gregoire : compte admin, un profil (groupes vides : « admin sans groupe ») ;
//   - Raglem   : compte actif, deux profils — Léo (Famille + ChuTeam, avec photo) et
//                Lou (désactivée, avec photo) ;
//   - paul     : compte DÉSACTIVÉ, son profil aussi (purge possible) ;
//   - marie    : compte actif, un profil SANS groupe (candidate aux ajouts) ;
//   - Système  : compte système, aucune action possible.

import { Navigate, Route, Routes } from 'react-router-dom'
import AccountsTab from '../pages/admin/AccountsTab'
import AdminPage from '../pages/admin/AdminPage'
import GroupsTab from '../pages/admin/GroupsTab'
import InventoryTab from '../pages/admin/InventoryTab'
import ProfilesTab from '../pages/admin/ProfilesTab'
import ReassignTab from '../pages/admin/ReassignTab'
import { ROUTES } from '../routes'
import { authState, renderWithAuth } from './renderWithAuth'

function account(overrides) {
  return {
    is_admin: false,
    is_system: false,
    is_active: true,
    must_change_password: false,
    active_sessions: 0,
    created_at: '2026-10-19T10:00:00',
    profiles: [],
    ...overrides,
  }
}

function profile(overrides) {
  return {
    groups: [],
    theme: null,
    deactivated_at: null,
    photo_url: null,
    thumbnail_url: null,
    ...overrides,
  }
}

export function adminInventory() {
  return {
    accounts: [
      account({
        id: 1,
        username: 'Gregoire',
        is_admin: true,
        active_sessions: 2,
        profiles: [profile({ id: 1, display_name: 'Grégoire' })],
      }),
      account({
        id: 2,
        username: 'Raglem',
        active_sessions: 1,
        must_change_password: true,
        profiles: [
          profile({
            id: 10,
            display_name: 'Léo',
            groups: ['famille', 'chuteam'],
            theme: 'famille',
            photo_url: '/media/profiles/10.webp',
            thumbnail_url: '/media/profiles/10-thumb.webp',
          }),
          profile({
            id: 11,
            display_name: 'Lou',
            groups: ['famille'],
            deactivated_at: '2026-12-01T09:00:00',
            photo_url: '/media/profiles/11.webp',
            thumbnail_url: '/media/profiles/11-thumb.webp',
          }),
        ],
      }),
      account({
        id: 3,
        username: 'paul',
        is_active: false,
        profiles: [profile({ id: 20, display_name: 'Paul', groups: ['chuteam'], deactivated_at: '2026-11-20T09:00:00' })],
      }),
      account({
        id: 5,
        username: 'marie',
        created_at: '2026-11-02T10:00:00',
        profiles: [profile({ id: 30, display_name: 'Marie' })],
      }),
      account({
        id: 4,
        username: 'Système',
        is_system: true,
        profiles: [profile({ id: 99, display_name: 'Système', deactivated_at: '2026-10-19T10:00:00' })],
      }),
    ],
    groups: [
      { slug: 'famille', name: 'Famille', members: 2 },
      { slug: 'chuteam', name: 'ChuTeam', members: 2 },
    ],
  }
}

// GET /admin/recipes : deux recettes de Système, une de Léo.
export function adminRecipes() {
  return [
    { id: 4, title: 'Far breton', owner: { profile_id: 99, display_name: 'Système', account_username: 'Système', is_system: true } },
    { id: 5, title: 'Kouign-amann', owner: { profile_id: 99, display_name: 'Système', account_username: 'Système', is_system: true } },
    { id: 7, title: 'Crêpes', owner: { profile_id: 10, display_name: 'Léo', account_username: 'Raglem', is_system: false } },
  ]
}

// L'administration montée comme dans App.jsx, à l'adresse demandée, par un admin.
// Renvoie le rendu ET l'état d'authentification factice (`auth.refresh`… sont des espions).
export function showAdmin(route = ROUTES.admin) {
  const auth = authState({
    account: { id: 1, username: 'Gregoire', is_admin: true, must_change_password: false },
    profile: { id: 1, display_name: 'Grégoire', photo_url: null, thumbnail_url: null },
  })
  const view = renderWithAuth(
    <Routes>
      <Route path={ROUTES.admin} element={<AdminPage />}>
        <Route index element={<Navigate to={ROUTES.adminInventory} replace />} />
        <Route path={ROUTES.adminInventory} element={<InventoryTab />} />
        <Route path={ROUTES.adminAccounts} element={<AccountsTab />} />
        <Route path={ROUTES.adminProfiles} element={<ProfilesTab />} />
        <Route path={ROUTES.adminGroups} element={<GroupsTab />} />
        <Route path={ROUTES.adminReassign} element={<ReassignTab />} />
      </Route>
    </Routes>,
    { auth, route },
  )
  return { ...view, auth }
}
