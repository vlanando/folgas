// Configuração PÚBLICA do cliente. A "anon key" do Supabase foi feita para ficar no navegador:
// quem protege seus dados são as políticas RLS do banco (supabase/migrations). NUNCA coloque aqui
// a chave de administrador do Supabase, a chave da IA ou a chave privada de notificações.
// Enquanto SUPABASE_URL estiver vazio, o app funciona em "modo local" (sem login e sem sincronização).
export const CONFIG = {
  SUPABASE_URL: "",       // ex.: https://abcdxyz.supabase.co
  SUPABASE_ANON_KEY: "",  // chave "anon public" (Project Settings > API)
  VAPID_PUBLIC_KEY: "",   // chave PÚBLICA para notificações push (veja CONFIGURACAO.md)
};
