import fs from 'node:fs';
import vm from 'node:vm';
import { VERIFIED_CAREER_DATABASE } from '../lib/verifiedCareerDatabase.js';
import { getAllCareerCardSlugs, getCareerCard } from '../lib/careerCardsData.js';
const catalog={};
const set=(slug,section,field,value)=>{catalog[slug]??={};catalog[slug][section]??={};const parts=field.split('.');let node=catalog[slug][section];for(const key of parts.slice(0,-1))node=node[key]??={};node[parts.at(-1)]=value};
const excluded=new Set(['slug','id','aliases','sourceNotes','lastReviewedDate','reviewStatus','riasecCode','relatedCareerSlugs']);
const skip=(path)=>path.some(x=>excluded.has(x))||path.includes('institutes')||path.includes('entranceExams')&&path.at(-1)==='name'||path.includes('scholarships')&&path.at(-1)==='name';
function card(slug,value,path=[]){if(typeof value==='string'){if(!skip(path))set(slug,'card',path.join('.'),value);return}if(Array.isArray(value)){value.forEach((v,i)=>card(slug,v,[...path,String(i)]));return}if(value&&typeof value==='object')for(const [k,v]of Object.entries(value))card(slug,v,[...path,k])}
for(const [slug,c]of Object.entries(VERIFIED_CAREER_DATABASE))for(const field of ['title','traitName','pathway','fees','incomeRange','growthPath','whyItFits','suits'])if(typeof c[field]==='string')set(slug,'verified',field,c[field]);
for(const slug of getAllCareerCardSlugs())card(slug,getCareerCard(slug));
const student=fs.readFileSync(new URL('../components/StudentDashboard.jsx',import.meta.url),'utf8');for(const line of student.split(/\r?\n/)){if(!line.includes("{ id: 'c")||!line.includes('slug:'))continue;try{const c=vm.runInNewContext(`(${line.trim().replace(/,$/,'')})`);for(const f of ['title','desc','outlook'])if(typeof c[f]==='string')set(c.slug,'student',f,c[f]);(c.skills||[]).forEach((x,i)=>set(c.slug,'student',`skills.${i}`,x));}catch{}}
const switcher=fs.readFileSync(new URL('../components/CareerSwitcherDashboard.jsx',import.meta.url),'utf8');const start=switcher.indexOf('keySkills: slug ===');const end=switcher.indexOf('\n      };',start);const block=switcher.slice(start,end);const explicit=new Map();for(const m of block.matchAll(/slug === '([^']+)'\s*\?\s*\[([^\]]+)\]/g))explicit.set(m[1],[...m[2].matchAll(/'([^']+)'/g)].map(x=>x[1]));const fallback=[...((block.match(/:\s*\[([^\]]+)\]\s*$/s)||[])[1]||'').matchAll(/'([^']+)'/g)].map(x=>x[1]);for(const slug of Object.keys(VERIFIED_CAREER_DATABASE))(explicit.get(slug)||fallback).forEach((x,i)=>set(slug,'switcher',`keySkills.${i}`,x));
const path=new URL('../lib/i18n/translations/en.json',import.meta.url);const dict=JSON.parse(fs.readFileSync(path,'utf8'));dict.careerCatalog=catalog;fs.writeFileSync(path,JSON.stringify(dict,null,2)+'\n','utf8');
console.log('Wrote English career catalog for',Object.keys(catalog).length,'careers.');
