// Sincronização entre aparelhos por um repositório privado do GitHub.
// dados.json guarda os documentos; fotos/<id>.jpg guarda as fotos. A chave fica só neste aparelho.
const Fusao=(()=>{
  const canon=v=>Array.isArray(v)?'['+v.map(canon).join()+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>JSON.stringify(k)+':'+canon(v[k])).join()+'}':JSON.stringify(v??null);
  const vence=(a,b)=>(a.em||0)!==(b.em||0)?(a.em||0)>(b.em||0):canon(a)>=canon(b); // mesmo resultado nos dois aparelhos
  const une=(a,b)=>[...new Set([...(a||[]),...(b||[])])];
  // notas: cada campo tem sua própria hora, então opinião num aparelho e estrelas no outro convivem
  const nota=(x,y)=>{
    const [a,b]=vence(x,y)?[x,y]:[y,x],fx=une(a.fx,b.fx).sort();
    if(a.apagado)return fx.length?{...a,fx}:a;
    const o=b.apagado?{}:b,r={},t={},hora=(n,k)=>n.t?.[k]??(k in n?n.em||0:-1);
    for(const k of une(Object.keys(a),Object.keys(o)).sort()){if(['em','t','fx','fotos','apagado'].includes(k))continue;
      const ha=hora(a,k),hb=hora(o,k),d=ha>hb||(ha===hb&&canon(a[k])>=canon(o[k]))?a:o;r[k]=d[k];t[k]=Math.max(ha,hb)}
    const fotos=une(a.fotos,o.fotos).filter(f=>!fx.includes(f));
    if(fotos.length)r.fotos=fotos;if(fx.length)r.fx=fx;r.t=t;r.em=Math.max(a.em||0,b.em||0);return r};
  // biblioteca: vale a importação mais nova, sem perder livros que só a outra tem
  const bib=(x,y)=>{const [a,b]=vence(x,y)?[x,y]:[y,x],m=new Map((a.livros||[]).map(l=>[l.a,l]));
    for(const l of b.livros||[]){const v=m.get(l.a);if(!v)m.set(l.a,l);else if(l.lido&&!v.lido)m.set(l.a,{...v,lido:true})}return{...a,livros:[...m.values()]}};
  const doc=(k,a,b)=>{if(!a)return b;if(!b||canon(a)===canon(b))return a;
    if(k.startsWith('notas/'))return nota(a,b);if(k.startsWith('biblioteca/'))return bib(a,b);
    return !a.apagado===!b.apagado?(vence(a,b)?a:b):a.apagado?a:b};
  return{canon,doc,nota,valida:k=>/^(biblioteca|notas|manuais)\/[\w-]+$/.test(k)};
})();

const criaSinc=({aplica,redesenha,fotoIds,fotoLe,fotoPoe,fotoApaga,b64,mostra})=>{
  const L=localStorage;let cfg=null,ramo=null,rodando=false,denovo=false,tempo;
  try{cfg=JSON.parse(L.getItem('sinc')||'null')}catch{}
  const api=async(c,m='GET',corpo,cru)=>{const x=new AbortController(),t=setTimeout(()=>x.abort(),60000);try{
    const r=await fetch('https://api.github.com/repos/'+cfg.repo+c,{method:m,cache:'no-store',signal:x.signal,headers:{Authorization:'Bearer '+cfg.chave,Accept:cru?'application/vnd.github.raw+json':'application/vnd.github+json'},body:corpo&&JSON.stringify(corpo)});
    if(!r.ok){const e=Error('HTTP '+r.status);e.s=r.status;e.limite=r.status===429||r.headers.get('retry-after')||r.headers.get('x-ratelimit-remaining')==='0';throw e}
    return cru?await r.arrayBuffer():r.status===204?null:await r.json()}finally{clearTimeout(t)}};
  const frase=e=>e.f||(e.limite?'O GitHub pediu uma pausa. Tento de novo em instantes.':{401:'A chave do GitHub é inválida ou venceu.',403:'A chave não tem permissão de escrita. Em Contents, escolha Read and write.',404:'Não encontrei o repositório. Confira o nome e se a chave dá acesso a ele.'}[e.s]||(navigator.onLine===false||e.name==='TypeError'||e.name==='AbortError'?'Sem conexão com o GitHub. Tento de novo depois.':'Não consegui sincronizar. Tento de novo depois.'));
  const falha=f=>Object.assign(Error(f),{f});
  const arvore=async()=>{try{const a=await api('/git/trees/'+encodeURIComponent(ramo)+'?recursive=1');return new Map(a.tree.filter(x=>x.type==='blob').map(x=>[x.path,x.sha]))}catch(e){if(e.s===409)return new Map();throw e}}; // 409: repositório ainda vazio
  const uma=async()=>{
    if(!ramo){const r=await api('');if(!r.private)throw falha('Esse repositório é público. Use um privado, para ninguém ver suas opiniões e fotos.');ramo=r.default_branch||'main'}
    const marca=L.getItem('sinc-sujo'),arq=await arvore(),sha=arq.get('dados.json');
    if(sha&&sha===L.getItem('sinc-sha')&&!marca)return;
    let rem={};
    if(sha){const t=new TextDecoder().decode(await api('/git/blobs/'+sha,'GET',null,true));try{rem=JSON.parse(t).docs}catch{rem=null}
      if(!rem||typeof rem!=='object')throw falha('O arquivo de dados no GitHub está danificado. Não mexi em nada.')}
    rem=Object.fromEntries(Object.entries(rem).filter(([k,v])=>Fusao.valida(k)&&v&&typeof v==='object'));
    const docs=await aplica(rem),usa=new Set(),fora=new Set();
    for(const k in docs)if(k.startsWith('notas/')){(docs[k].fx||[]).forEach(f=>fora.add(f));if(!docs[k].apagado)(docs[k].fotos||[]).forEach(f=>usa.add(f))}
    const aqui=new Set(await fotoIds()),nome=f=>'fotos/'+f+'.jpg',cam=f=>'/contents/fotos/'+encodeURIComponent(f)+'.jpg';
    const sobe=[...usa].filter(f=>aqui.has(f)&&!arq.has(nome(f)));let n=0;
    for(const f of sobe){mostra(`Enviando foto ${++n} de ${sobe.length}…`);const x=await fotoLe(f);if(x)await api(cam(f),'PUT',{message:'Foto',branch:arq.size||n>1?ramo:undefined,content:await b64(x.buf)})}
    if(Fusao.canon(docs)!==Fusao.canon(rem)){const r=await api('/contents/dados.json','PUT',{message:'Atualiza o catálogo',sha,content:await b64(new TextEncoder().encode(JSON.stringify({versao:1,docs})))});arq.set('dados.json',r.content.sha)}
    const desce=[...usa].filter(f=>!aqui.has(f)&&arq.has(nome(f)));n=0;
    for(const f of desce){mostra(`Recebendo foto ${++n} de ${desce.length}…`);await fotoPoe(f,await api('/git/blobs/'+arq.get(nome(f)),'GET',null,true))}
    if(desce.length)await redesenha();
    for(const f of fora)if(!usa.has(f)){if(aqui.has(f))await fotoApaga(f);if(arq.has(nome(f)))await api(cam(f),'DELETE',{message:'Apaga foto',sha:arq.get(nome(f))})}
    L.setItem('sinc-sha',arq.get('dados.json')||'');if(L.getItem('sinc-sujo')===marca)L.removeItem('sinc-sujo');
  };
  const roda=async()=>{
    if(!cfg)return false;if(rodando){denovo=true;return}
    rodando=true;denovo=false;clearTimeout(tempo);mostra('Sincronizando…');let ok=false;
    try{for(let i=0;;i++)try{await uma();break}catch(e){if(![409,422].includes(e.s)||i>4)throw e;await new Promise(r=>setTimeout(r,400*(i+1)))} // o outro aparelho gravou no meio: junta e tenta de novo
      ok=true;mostra('Sincronizado às '+new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}))}
    catch(e){mostra(frase(e),true)}finally{rodando=false}
    if(ok&&(denovo||L.getItem('sinc-sujo')))agenda(1500);return ok};
  const agenda=ms=>{clearTimeout(tempo);if(cfg)tempo=setTimeout(roda,ms)};
  const suja=()=>{L.setItem('sinc-sujo',Date.now()+'-'+Math.random());agenda(3000)};
  const visivel=()=>{if(!document.hidden)roda();else if(L.getItem('sinc-sujo'))roda()};
  document.addEventListener('visibilitychange',visivel);addEventListener('online',()=>roda());
  setInterval(()=>{if(!document.hidden&&!rodando)roda()},60000);
  return{roda,suja,ligado:()=>!!cfg,repo:()=>cfg?.repo||'',
    async liga(repo,chave){const antes=cfg;cfg={repo,chave};ramo=null;L.removeItem('sinc-sha');L.setItem('sinc-sujo','1');const ok=await roda();if(ok)L.setItem('sinc',JSON.stringify(cfg));else cfg=antes;return ok},
    desliga(){cfg=null;ramo=null;clearTimeout(tempo);L.removeItem('sinc');L.removeItem('sinc-sha');mostra('')}};
};
