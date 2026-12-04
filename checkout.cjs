const products = require('../catalog.cjs');
const base = 'https://silver-kataifi-ecd2d1.netlify.app';
const json = (statusCode, data) => ({statusCode,headers:{'Content-Type':'application/json','Cache-Control':'no-store'},body:JSON.stringify(data)});
exports.handler = async event => {
  if (event.httpMethod !== 'POST') return json(405,{error:'Método no permitido'});
  if (event.headers.origin !== base) return json(403,{error:'Origen no permitido'});
  const key = process.env.STRIPE_TEST_KEY || '';
  if (!/^sk_test_/.test(key)) return json(503,{error:'Solo se admiten claves de prueba'});
  if (!event.body || event.body.length > 16000) return json(400,{error:'Solicitud incorrecta'});
  try {
    const {cart} = JSON.parse(event.body);
    if (!Array.isArray(cart)||!cart.length||cart.length>40) return json(400,{error:'Carrito incorrecto'});
    const form = new URLSearchParams({mode:'payment',success_url:base+'/?payment=test-return',cancel_url:base+'/?payment=cancel', 'metadata[store]':'NOVAK-DEMO'});
    const seen=new Set();let total=0,units=0;
    function line(i,name,price,qty){const prefix=`line_items[${i}]`;form.set(prefix+'[price_data][currency]','eur');form.set(prefix+'[price_data][unit_amount]',String(price));form.set(prefix+'[price_data][product_data][name]',name);form.set(prefix+'[quantity]',String(qty));}
    for (const [i,x] of cart.entries()) {
      if(!x||!Object.hasOwn(products,x.id)) return json(400,{error:'Producto no válido'});
      const p=products[x.id],k=x.id+':'+x.size;
      if(!p[2].includes(x.size)||!Number.isInteger(x.qty)||x.qty<1||x.qty>10||seen.has(k))return json(400,{error:'Talla o cantidad no válida'});
      seen.add(k);total+=p[1]*x.qty;units+=x.qty;line(i,p[0]+' / '+x.size+' (DEMO)',p[1],x.qty);
    }
    if(units>40)return json(400,{error:'Demasiadas unidades'});
    if(total<8000)line(cart.length,'Envío de prueba',495,1);
    const r=await fetch('https://api.stripe.com/v1/checkout/sessions',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/x-www-form-urlencoded'},body:form,signal:AbortSignal.timeout(15000)});
    const j=await r.json();
    if(!r.ok||j.livemode!==false||typeof j.url!=='string'||!j.url.startsWith('https://checkout.stripe.com/'))return json(502,{error:'No se pudo iniciar Stripe de prueba'});
    return json(200,{url:j.url});
  }catch{return json(400,{error:'No se pudo completar la solicitud'});}
};
