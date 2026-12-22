// When the server starts: if phones were let in last time, they still are (server/phone.ts).
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') (await import('./server/phone')).phone().resume();
}
