const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const PORT=process.env.PORT||3000, ROOT=__dirname, DB=path.join(ROOT,'data.json');
const sessions=new Set(), clients=new Set();
function load(){return JSON.parse(fs.readFileSync(DB,'utf8'))} function save(d){fs.writeFileSync(DB,JSON.stringify(d,null,2)); broadcast(d)}
function broadcast(d){const msg=`data: ${JSON.stringify({menu:d.menu,orders:d.orders})}\n\n`; for(const r of clients) try{r.write(msg)}catch{clients.delete(r)}}
function json(res,code,obj){res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj))}
function body(req){return new Promise((ok,no)=>{let s='';req.on('data',c=>{s+=c;if(s.length>1e6)req.destroy()});req.on('end',()=>{try{ok(s?JSON.parse(s):{})}catch(e){no(e)}})})}
function auth(req){const t=(req.headers.authorization||'').replace(/^Bearer\s+/,'');return sessions.has(t)}
function safeItem(x){return {id:String(x.id),name:String(x.name||''),category:String(x.category||''),price:Number(x.price)||0,stockCount:Math.max(0,Number(x.stockCount)||0),inStock:!!x.inStock,icon:String(x.icon||'☕'),image:String(x.image||''),description:String(x.description||''),sortOrder:Number(x.sortOrder)||0}}
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.json':'application/json','.css':'text/css'};
const server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://x');
 if(u.pathname==='/api/state'&&req.method==='GET'){const d=load();return json(res,200,{menu:d.menu,orders:d.orders})}
 if(u.pathname==='/api/events'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive'});clients.add(res);res.write('retry: 1500\n\n');req.on('close',()=>clients.delete(res));return}
 if(u.pathname==='/api/token'&&req.method==='POST'){const d=load(),day=new Date().toISOString().slice(0,10);if(d.counter.dateKey!==day){d.counter={dateKey:day,value:101}}const code=`CK-${d.counter.value++}`;fs.writeFileSync(DB,JSON.stringify(d,null,2));return json(res,200,{tokenCode:code})}
 if(u.pathname==='/api/orders'&&req.method==='POST'){const b=await body(req),d=load();if(!b.order||!Array.isArray(b.order.items))return json(res,400,{error:'Invalid order'});d.orders.unshift(b.order);for(const s of (b.stockUpdates||[])){const it=d.menu.find(x=>x.id===s.id);if(it){it.stockCount=Math.max(0,Number(s.stockCount)||0);it.inStock=!!s.inStock}}save(d);return json(res,201,{ok:true})}
 if(u.pathname==='/api/owner/login'&&req.method==='POST'){const b=await body(req),d=load();if((b.email===d.owner.email&&b.password===d.owner.password)||(b.demo===true)){const t=crypto.randomBytes(24).toString('hex');sessions.add(t);return json(res,200,{token:t,email:b.demo?'Demo Owner':d.owner.email})}return json(res,401,{error:'Invalid owner credentials'})}
 if(u.pathname.startsWith('/api/owner/')&&!auth(req))return json(res,401,{error:'Owner login required'});
 let m=u.pathname.match(/^\/api\/owner\/orders\/([^/]+)$/); if(m&&req.method==='PATCH'){const b=await body(req),d=load(),o=d.orders.find(x=>x.id===decodeURIComponent(m[1]));if(!o)return json(res,404,{error:'Order not found'});if(b.status)o.status=b.status;if(b.paymentStatus)o.paymentStatus=b.paymentStatus;save(d);return json(res,200,{ok:true})}
 m=u.pathname.match(/^\/api\/owner\/menu\/([^/]+)$/); if(m&&req.method==='PATCH'){const b=await body(req),d=load(),it=d.menu.find(x=>x.id===decodeURIComponent(m[1]));if(!it)return json(res,404,{error:'Item not found'});Object.assign(it,b);save(d);return json(res,200,{ok:true})}
 if(u.pathname==='/api/owner/menu'&&req.method==='POST'){const b=await body(req),d=load();d.menu.unshift(safeItem(b));save(d);return json(res,201,{ok:true})}
 if(m&&req.method==='DELETE'){const d=load();d.menu=d.menu.filter(x=>x.id!==decodeURIComponent(m[1]));save(d);return json(res,200,{ok:true})}
 if(req.method==='GET'){let p=u.pathname==='/'?'/index.html':u.pathname;p=path.normalize(p).replace(/^(\.\.[/\\])+/, '');const f=path.join(ROOT,p);if(f.startsWith(ROOT)&&fs.existsSync(f)&&fs.statSync(f).isFile()){res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream'});return fs.createReadStream(f).pipe(res)}}
 json(res,404,{error:'Not found'});
}catch(e){console.error(e);json(res,500,{error:'Server error'})}});
server.listen(PORT,()=>console.log(`Copper Kettle running on http://localhost:${PORT}`));
