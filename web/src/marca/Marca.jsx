import { MARCA } from './contacto'
import './marca.css'

export function Toldo({ tam = 36 }) {
  return (
    <svg width={tam} height={tam} viewBox="0 0 40 40" aria-hidden="true">
      <rect x="5" y="14" width="30" height="22" rx="3" fill="#fff" stroke="#14172b" strokeWidth="3" />
      <path d="M4 5h32l2 10H2z" fill="#1d3fbb" />
      <path d="M12 5h5.6l-.6 10h-7zM23 5h5.400l2 10h-7z" fill="#fff" />
      <path
        d="M2 15h7.200a3.600 3.600 0 0 1-7.200 0zM16.400 15h7.200a3.600 3.600 0 0 1-7.200 0zM30.800 15H38a3.600 3.600 0 0 1-7.200 0z"
        fill="#1d3fbb"
      />
      <path
        d="M9.200 15h7.200a3.600 3.600 0 0 1-7.200 0zM23.600 15h7.200a3.600 3.600 0 0 1-7.200 0z"
        fill="#fff"
        stroke="#1d3fbb"
        strokeWidth=".8"
      />
      <path d="M24 24h6v6h-6z" fill="#ffcf24" />
    </svg>
  )
}

export default function Marca({ tam }) {
  return (
    <span className="marca-propia">
      <Toldo tam={tam} />
      {MARCA}
    </span>
  )
}
