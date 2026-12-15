import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
export const portalPages=['alliance-hub.html','portal-updates.html'];
export async function portalSources(){
 const available=new Set(await fs.readdir(root)),html=(await Promise.all(portalPages.map(page=>fs.readFile(path.join(root,page),'utf8')))).join('\n');
 const styles=new Set([...html.matchAll(/(?:href|src)="(?:\.\/)?([\w-]+\.css)/g)].map(m=>m[1]));
 const pending=[...html.matchAll(/(?:href|src)="(?:\.\/)?([\w-]+\.(?:js|mjs))/g)].map(m=>m[1]),scripts=new Set();
 while(pending.length){const file=pending.pop();if(scripts.has(file)||!available.has(file))continue;scripts.add(file);const source=await fs.readFile(path.join(root,file),'utf8');for(const match of source.matchAll(/(?:\.\/)([\w-]+\.(?:js|mjs|css))/g)){if(match[1].endsWith('.css'))styles.add(match[1]);else pending.push(match[1]);}}
 return {styles:[...styles].filter(file=>file!=='hub-theme.css').sort(),scripts:[...scripts].sort()};
}
export async function portalStyleSources(){return (await portalSources()).styles;}
// Fallback colours preserve shared components on non-portal pages. Palette values,
// embedded artwork and comments are deliberately outside this literal-colour check.
export function fixedColors(css){
 const stripped=css.replace(/\/\*[\s\S]*?\*\//g,'').replace(/url\((?:[^()'"\s]|'[^']*'|"[^"]*"|\s)*\)/g,'');
 let text='',depth=0;
 for(let i=0;i<stripped.length;i++){if(stripped.startsWith('var(',i)){depth=1;i+=4;while(i<stripped.length&&depth){if(stripped[i]==='(')depth++;if(stripped[i]===')')depth--;i++;}i--;text+='var()';}else text+=stripped[i];}
 return [...text.matchAll(/(?:^|[;{])\s*([\w-]+)\s*:\s*([^;}]+)/g)].filter(([,property])=>/^(?:--|color|background|border|outline|fill|stroke|accent-color|caret-color|box-shadow|text-shadow|scrollbar-color)/.test(property)).flatMap(([,property,value])=>[...value.matchAll(/#[\da-f]{3,8}\b|rgba?\([^)]*\)|\b(?:white|black|navy|ivory)\b/gi)].map(match=>property+': '+match[0]));
}
export async function auditPortalThemes(){
 const errors=[],expected=JSON.parse(await fs.readFile(path.join(root,'portal-style-sources.json'),'utf8')),actual=await portalStyleSources();
 if(JSON.stringify(expected)!==JSON.stringify(actual))errors.push('Update portal-style-sources.json to cover every static and lazy-loaded stylesheet.');
 for(const file of actual){const colors=fixedColors(await fs.readFile(path.join(root,file),'utf8'));if(colors.length)errors.push(file+': use shared theme tokens: '+colors.slice(0,8).join(', '));}
 for(const file of [...portalPages,...(await portalSources()).scripts]){
  if(/export|bookmark/.test(file)||file==='nvsp-roster-import.mjs')continue; // Export/roster bookmark code runs outside the portal.
  const source=await fs.readFile(path.join(root,file),'utf8');
  const styles=[...source.matchAll(/style="([^"]*)"/g)].map(m=>'inline{'+m[1]+'}');
  styles.push(...[...source.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m=>m[1]));
  styles.push(...[...source.matchAll(/style\.textContent\s*=\s*(['"`])([\s\S]*?)\1/g)].map(m=>m[2]));
  styles.push(...[...source.matchAll(/\.style\.cssText\s*=\s*(['"])([^'"\n]*)\1/g)].map(m=>'inline{'+m[2]+'}'));
  styles.push(...[...source.matchAll(/(?:const|let)\s+\w*Styles\s*=\s*`([\s\S]*?)`/g)].map(m=>m[1]));
  const colors=styles.flatMap(fixedColors);if(colors.length)errors.push(file+': inline UI must use shared tokens: '+colors.slice(0,8).join(', '));
 }
 return errors;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){const errors=await auditPortalThemes();if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}else console.log('All portal stylesheet sources use the shared colour system.');}
