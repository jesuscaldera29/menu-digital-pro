import { desc, eq, like, or } from 'drizzle-orm';
import { Hono } from 'hono';
import { getDb } from '../db';
import { prospects, prospectActivities } from '../db/schema';
import { requireAuth, requireSuperadmin, type AppVariables } from '../middleware/auth';
import type { Env } from '../types';

export const prospectRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();
prospectRoutes.use('*', requireAuth, requireSuperadmin);

const clean = (v: unknown, max = 500) => typeof v === 'string' ? v.trim().slice(0, max) : '';
const statuses = ['nuevo','investigado','borrador','aprobado','contactado','respondio','interesado','no_interesado','no_contactar'] as const;

prospectRoutes.get('/', async (c) => {
  const db = getDb(c.env.DB);
  const q = clean(c.req.query('q'), 100);
  const status = clean(c.req.query('status'), 40);
  const filters = [];
  if (q) filters.push(or(like(prospects.businessName, `%${q}%`), like(prospects.email, `%${q}%`), like(prospects.category, `%${q}%`))!);
  if (status && statuses.includes(status as typeof statuses[number])) filters.push(eq(prospects.status, status));
  const rows = await db.select().from(prospects).where(filters.length ? filters.length === 1 ? filters[0] : or(...filters) : undefined).orderBy(desc(prospects.createdAt)).limit(250).all();
  const counts = await db.select().from(prospects).all();
  return c.json({
    prospects: rows,
    stats: {
      total: counts.length,
      withoutWhatsappVisible: counts.filter(x => x.whatsappStatus === 'no_visible').length,
      drafts: counts.filter(x => ['borrador','aprobado'].includes(x.status)).length,
      contacted: counts.filter(x => ['contactado','respondio','interesado'].includes(x.status)).length,
      interested: counts.filter(x => x.status === 'interesado').length,
    },
  });
});

prospectRoutes.post('/', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !clean(body.businessName,120) || !clean(body.sourceUrl,500)) return c.json({ error: 'Nombre del negocio y fuente pública son obligatorios' },400);
  const db = getDb(c.env.DB);
  const id = crypto.randomUUID();
  const email = clean(body.email,180).toLowerCase();
  const phone = clean(body.phone,40);
  const sourceUrl = clean(body.sourceUrl,500);
  const duplicate = await db.select({id:prospects.id}).from(prospects).where(or(
    like(prospects.businessName, clean(body.businessName,120)),
    ...(email ? [eq(prospects.email,email)] : []),
    ...(phone ? [eq(prospects.phone,phone)] : []),
  )).get();
  if (duplicate) return c.json({error:'Parece que este negocio ya está registrado', duplicateId:duplicate.id},409);
  await db.insert(prospects).values({
    id, businessName:clean(body.businessName,120), category:clean(body.category,80)||'Comidas rápidas',
    city:'Montería', address:clean(body.address,220), phone,
    whatsappStatus: body.whatsappStatus === 'verified' ? 'verified' : 'no_visible',
    email, website:clean(body.website,300), instagramUrl:clean(body.instagramUrl,300),
    facebookUrl:clean(body.facebookUrl,300), contactUrl:clean(body.contactUrl,300),
    sourceUrl, menuUrl:clean(body.menuUrl,300), opportunity:clean(body.opportunity,1000),
    status:'nuevo', createdAt:new Date().toISOString(), updatedAt:new Date().toISOString(),
  });
  await db.insert(prospectActivities).values({id:crypto.randomUUID(),prospectId:id,action:'prospect_added',note:'Registrado manualmente desde el panel',createdAt:new Date().toISOString()});
  return c.json({id,ok:true},201);
});

prospectRoutes.post('/:id/draft', async (c) => {
  const id=c.req.param('id'), db=getDb(c.env.DB);
  const p=await db.select().from(prospects).where(eq(prospects.id,id)).get();
  if(!p) return c.notFound();
  if(p.doNotContact || p.status==='no_contactar') return c.json({error:'Este negocio está marcado para no contactar'},409);
  const prompt=`Redacta un primer correo comercial breve, respetuoso y personalizado en español colombiano para ofrecer Menú Digital Pro a este negocio. No inventes datos, resultados ni que conocemos personalmente el negocio. Pide permiso para mostrar la demo. Incluye la URL https://menu-digital-pro.jesuscaldera2000.workers.dev/demo. Negocio: ${p.businessName}. Categoría: ${p.category}. Ciudad: Montería. Oportunidad observada: ${p.opportunity||'Podría organizar su catálogo y facilitar la gestión de pedidos'}. Devuelve JSON con subject y body.`;
  let subject=`Una idea para organizar los pedidos de ${p.businessName}`;
  let body=`Hola, equipo de ${p.businessName}:\n\nSoy del equipo de Menú Digital Pro. Desarrollamos una solución para presentar productos, precios y fotografías en un menú digital, compartirlo mediante un enlace o código QR y centralizar los pedidos para el equipo del negocio.\n\nCreemos que podría ser una alternativa útil para ${p.businessName}, si actualmente están buscando organizar mejor su catálogo y la atención de pedidos.\n\n¿Les interesaría que les compartamos más información? Pueden conocer una demostración aquí:\nhttps://menu-digital-pro.jesuscaldera2000.workers.dev/demo\n\nSi este contacto no es pertinente, nos lo pueden indicar y no volveremos a escribirles.\n\nSaludos,\nEquipo Menú Digital Pro`;
  if(c.env.AI){
    try{
      const result=await c.env.AI.run('@cf/meta/llama-3.1-8b-instruct',{messages:[{role:'system',content:'Responde solo JSON válido con claves subject y body.'},{role:'user',content:prompt}]}) as any;
      const raw=String(result?.response||'').replace(/^```json|^```|```$/gm,'').trim();
      const parsed=JSON.parse(raw); if(typeof parsed.subject==='string'&&typeof parsed.body==='string'){subject=parsed.subject.slice(0,180);body=parsed.body.slice(0,4000);}
    }catch{/* plantilla segura como respaldo */}
  }
  await db.update(prospects).set({draftSubject:subject,draftBody:body,status:'borrador',updatedAt:new Date().toISOString()}).where(eq(prospects.id,id));
  await db.insert(prospectActivities).values({id:crypto.randomUUID(),prospectId:id,action:'draft_created',note:'Borrador generado; requiere revisión humana',createdAt:new Date().toISOString()});
  return c.json({subject,body});
});

prospectRoutes.patch('/:id/draft', async(c)=>{
 const id=c.req.param('id'), body=await c.req.json().catch(()=>null), db=getDb(c.env.DB);
 if(!body||!clean(body.draftBody,4000)) return c.json({error:'El mensaje no puede estar vacío'},400);
 const p=await db.select().from(prospects).where(eq(prospects.id,id)).get();
 if(!p||p.doNotContact) return c.json({error:'Prospecto no disponible'},404);
 await db.update(prospects).set({draftSubject:clean(body.draftSubject,180),draftBody:clean(body.draftBody,4000),status:'borrador',updatedAt:new Date().toISOString()}).where(eq(prospects.id,id));
 return c.json({ok:true});
});

prospectRoutes.post('/:id/approve', async(c)=>{
 const id=c.req.param('id'),db=getDb(c.env.DB);
 const p=await db.select().from(prospects).where(eq(prospects.id,id)).get();
 if(!p||p.doNotContact||p.status==='no_contactar') return c.json({error:'Prospecto no disponible para aprobación'},409);
 if(!p.email) return c.json({error:'Agrega un correo comercial público antes de aprobar el contacto'},400);
 if(!p.draftBody?.trim()) return c.json({error:'Primero genera y revisa el borrador'},400);
 const now=new Date().toISOString();
 await db.update(prospects).set({status:'aprobado',approvedAt:now,updatedAt:now}).where(eq(prospects.id,id));
 await db.insert(prospectActivities).values({id:crypto.randomUUID(),prospectId:id,action:'approved',channel:'email',note:'Aprobado por superadministrador. No se envió automáticamente.',createdAt:now});
 return c.json({ok:true,status:'aprobado',sendMode:'manual'});
});

prospectRoutes.post('/:id/contacted', async(c)=>{
 const id=c.req.param('id'),db=getDb(c.env.DB);
 const p=await db.select().from(prospects).where(eq(prospects.id,id)).get();
 if(!p||p.status!=='aprobado'||p.doNotContact) return c.json({error:'Solo puedes registrar contacto para un borrador aprobado'},409);
 const now=new Date().toISOString();
 await db.update(prospects).set({status:'contactado',contactedAt:now,updatedAt:now}).where(eq(prospects.id,id));
 await db.insert(prospectActivities).values({id:crypto.randomUUID(),prospectId:id,action:'contacted',channel:'email',note:'Usuario confirmó que realizó el envío fuera de la plataforma',createdAt:now});
 return c.json({ok:true});
});

prospectRoutes.post('/:id/opt-out', async(c)=>{
 const id=c.req.param('id'),db=getDb(c.env.DB);
 await db.update(prospects).set({doNotContact:true,status:'no_contactar',updatedAt:new Date().toISOString()}).where(eq(prospects.id,id));
 await db.insert(prospectActivities).values({id:crypto.randomUUID(),prospectId:id,action:'opt_out',note:'Exclusión permanente de futuros contactos',createdAt:new Date().toISOString()});
 return c.json({ok:true});
});

prospectRoutes.get('/:id/activities',async(c)=>{
 const db=getDb(c.env.DB);
 const rows=await db.select().from(prospectActivities).where(eq(prospectActivities.prospectId,c.req.param('id'))).orderBy(desc(prospectActivities.createdAt)).limit(100).all();
 return c.json({activities:rows});
});
