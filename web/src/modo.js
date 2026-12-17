export const ID_EJEMPLO = 'ejemplo'

export const ES_DEMO = Boolean(import.meta.env.VITE_DEMO)

export const enEjemplo = () => new RegExp(`^/${ID_EJEMPLO}(/|$)`).test(location.pathname)

const SIN_FIREBASE = ES_DEMO || !import.meta.env.VITE_FIREBASE_API_KEY

export const USA_MEMORIA = SIN_FIREBASE || enEjemplo()

export const modoCorrecto = () => SIN_FIREBASE || USA_MEMORIA === enEjemplo()

export const linkPublico = (id) => `${ES_DEMO ? 'https://tu-dominio.com' : location.origin}/${id}`
