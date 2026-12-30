// ... (outras funções que já existem no seu arquivo)

  async signOut() {
    // código que já está no seu arquivo
  },   // <--- CONFIRA SE TEM ESSA VÍRGULA AQUI

  async deleteAccount() {
    const sess = this.getSession();
    const token = sess?.accessToken || sess?.access_token;
    if (!token) throw new Error('Faça login antes de excluir a conta.');
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/delete_my_account`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: '{}'
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Erro ao excluir conta no servidor.');
    }
  }
};     // <--- TEM QUE FICAR ANTES DESTE FECHAMENTO };
