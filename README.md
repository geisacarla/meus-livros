# Meus livros

Catálogo pessoal de livros do Kindle para iPhone e Mac. É um app web estático: não tem servidor próprio, conta nem senha.

- Livros, opiniões e fotos ficam só em cada aparelho (IndexedDB). Use "Cópia de segurança" para guardar um arquivo ou juntar os dados de dois aparelhos.
- A lista vem de um favorito do Safari que lê a biblioteca no Kindle para Web e a copia para colar no app.
- O leitor usa endereços internos e não oficiais da Amazon, que podem mudar.

Para hospedar, sirva esta pasta por HTTPS em qualquer hospedagem estática, como o GitHub Pages.
- A sincronização é opcional e usa a API do GitHub com um repositório privado e uma chave que só abre esse repositório (`sync.js`). A chave nunca vai para este repositório.
