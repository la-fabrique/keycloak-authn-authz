export interface Document {
  id: string
  titre: string
  contenu: string
  owner: string
}

export interface AuthUser {
  sub: string
  preferred_username: string
}
