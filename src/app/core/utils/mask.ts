/** Oculta un DNI dejando los últimos 4 dígitos visibles: "30123456" → "•••• 3456". */
export function enmascararDni(dni: string): string {
  const limpio = dni.trim();
  if (limpio.length <= 4) return limpio;
  return `•••• ${limpio.slice(-4)}`;
}

/** Oculta un correo dejando la primera letra y el dominio: "ana@club.com" → "a••••@club.com". */
export function enmascararEmail(email: string): string {
  const [usuario, dominio] = email.split('@');
  if (!usuario || !dominio) return email;
  const visible = usuario.slice(0, 1);
  const puntos = '•'.repeat(Math.min(6, Math.max(3, usuario.length - 1)));
  return `${visible}${puntos}@${dominio}`;
}
