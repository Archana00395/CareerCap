import fs from 'node:fs';
import vm from 'node:vm';
import { VERIFIED_CAREER_DATABASE } from '../lib/verifiedCareerDatabase.js';
import { CAREER_CARDS, getAllCareerCardSlugs, getCareerCard } from '../lib/careerCardsData.js';
const locales=['en','hi','or','bn','te','mr','gu','ur','kn','ml'];
const required=new Set();
const add=(slug,section,field)=>required.add(`careerCatalog.${slug}.${section}.${field}`);
const neverTranslate=new Set(['slug','id','aliases','sourceNotes','lastReviewedDate','reviewStatus','riasecCode','relatedCareerSlugs']);
const skipPath=(path)=>path.some(x=>neverTranslate.has(x))||path.includes('institutes')||path.includes('entranceExams')&&path.at(-1)==='name'||path.includes('scholarships')&&path.at(-1)==='name';
const flattenCard=(slug,value,path=[])=>{if(typeof value==='string'){if(!skipPath(path))add(slug,'card',path.join('.'));return}if(Array.isArray(value)){value.forEach((v,i)=>flattenCard(slug,v,[...path,String(i)]));return}if(value&&typeof value==='object')for(const [k,v]of Object.entries(value))flattenCard(slug,v,[...path,k])};
for(const [slug,c] of Object.entries(VERIFIED_CAREER_DATABASE))for(const field of ['title','traitName','pathway','fees','incomeRange','growthPath','whyItFits','suits'])if(typeof c[field]==='string')add(slug,'verified',field);
for(const slug of getAllCareerCardSlugs())flattenCard(slug,getCareerCard(slug));
const studentSource=fs.readFileSync(new URL('../components/StudentDashboard.jsx',import.meta.url),'utf8');
for(const line of studentSource.split(/\r?\n/)){if(!line.includes("{ id: 'c")||!line.includes('slug:'))continue;try{const c=vm.runInNewContext(`(${line.trim().replace(/,$/,'')})`);for(const f of ['title','desc','outlook'])if(typeof c[f]==='string')add(c.slug,'student',f);(c.skills||[]).forEach((_,i)=>add(c.slug,'student',`skills.${i}`));}catch{}}
const switchSource=fs.readFileSync(new URL('../components/CareerSwitcherDashboard.jsx',import.meta.url),'utf8');const start=switchSource.indexOf('keySkills: slug ===');const end=switchSource.indexOf('\n      };',start);const block=switchSource.slice(start,end);const explicit=new Map();for(const m of block.matchAll(/slug === '([^']+)'\s*\?\s*\[([^\]]+)\]/g)){const skills=[...m[2].matchAll(/'([^']+)'/g)].map(x=>x[1]);explicit.set(m[1],skills)}const fallback=[...((block.match(/:\s*\[([^\]]+)\]\s*$/s)||[])[1]||'').matchAll(/'([^']+)'/g)].map(x=>x[1]);for(const slug of Object.keys(VERIFIED_CAREER_DATABASE)){const skills=explicit.get(slug)||fallback;skills.forEach((_,i)=>add(slug,'switcher',`keySkills.${i}`))}
const missing={};for(const locale of locales){const d=JSON.parse(fs.readFileSync(new URL(`../lib/i18n/translations/${locale}.json`,import.meta.url),'utf8'));missing[locale]=[];for(const key of required){const v=key.split('.').reduce((o,p)=>o&&o[p],d);if(typeof v!=='string'||!v.trim())missing[locale].push(key)}}
console.log(JSON.stringify({required:required.size,missing:Object.fromEntries(Object.entries(missing).map(([k,v])=>[k,v.length])),sampleMissing:missing.hi.slice(0,12)},null,2));
