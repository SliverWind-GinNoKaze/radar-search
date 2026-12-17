import {test,expect,spyOn} from 'bun:test';
import {searchbarFixture} from './helpers/searchbar-fixture.ts';
import {DEFAULT_SETTINGS} from '../src/settings/schema.ts';
for(const mode of ['vault','global'] as const)test('type first '+mode,async()=>{
 const f=await searchbarFixture({typeFirst:true,defaultMode:mode,vaultContentSearch:false},'page');
 try{
  expect(DEFAULT_SETTINGS.typeFirst).toBe(true);
  const b=f.bar;
  b._renderResultCategories();
  const click=(id:string)=>b._barLeft.querySelector<HTMLButtonElement>('[data-category="'+id+'"]')!.click();
  click('content');
  b._input.value='needle';await b._doSearch('needle');
  expect(b._resultCategory).toBe('content');
  expect(b._lastGroups.find(g=>g.title==='内容匹配')?.items).toHaveLength(2);
  expect(b._barLeft.querySelectorAll('[data-category]:disabled').length).toBe(0);
  click('commands');expect(b._resultCategory).toBe('commands');
  b._input.value='Fixture';await b._doSearch('Fixture');
  expect(b._lastGroups.find(g=>g.title==='命令匹配')?.items.length).toBeGreaterThan(0);
  expect(b.cfg.searchCommands).toBe(false);
  expect(f.errors).toEqual([]);
 }finally{await f.cleanup();}
});

for(const mode of ['vault','global'] as const)for(const presentation of ['floating','page'] as const){
 test(`type first waits without background searches: ${mode} ${presentation}`,async()=>{
  const f=await searchbarFixture({typeFirst:true,defaultMode:mode},presentation);
  try{
   const b=f.bar,vault=spyOn(b,'_searchVault'),global=spyOn(b,'_searchGlobal'),web=spyOn(b,'_searchWeb');
   const reads=spyOn(f.app.vault,'cachedRead'),index=spyOn(f.plugin.indexEngine,'search');
   const ai=spyOn(b,'_showAiResults').mockImplementation(()=>{});
   b._input.value='needle';b._input.dispatchEvent(new f.env.window.Event('input',{bubbles:true}));
   await new Promise(resolve=>setTimeout(resolve,250));
   b._executeSearch();await b._doSearch('needle');
   expect(vault).not.toHaveBeenCalled();expect(global).not.toHaveBeenCalled();expect(web).not.toHaveBeenCalled();
   expect(reads).not.toHaveBeenCalled();expect(index).not.toHaveBeenCalled();expect(ai).not.toHaveBeenCalled();
   expect(b._dropdownInner.textContent).toContain('请选择搜索类型');
   expect(b._barLeft.querySelector('[aria-pressed="true"]')).toBeNull();
   const tiles=b._dropdownInner.querySelectorAll<HTMLButtonElement>('.primecore-type-tile');
   expect(tiles).toHaveLength(8);
   expect([...tiles].map(tile=>tile.dataset.searchType)).toEqual(['files','nonMarkdown','markdown','content','tags','bookmarks','properties','commands']);
   expect([...tiles].every(tile=>tile.type==='button'&&tile.querySelector('.primecore-type-tile-icon')&&tile.querySelector('.primecore-type-tile-label'))).toBe(true);
   b._dropdownInner.querySelector<HTMLButtonElement>('[data-search-type="content"]')!.click();await new Promise(resolve=>setTimeout(resolve,30));
   expect(vault).toHaveBeenCalledTimes(1);expect(global).not.toHaveBeenCalled();
   expect(b._lastGroups.filter(group=>group.items.length).map(group=>group.title)).toEqual(['内容匹配']);
   expect(b._lastGroups.find(group=>group.title==='内容匹配')?.items).toHaveLength(2);
   b._input.value='Second';b._input.dispatchEvent(new f.env.window.Event('input',{bubbles:true}));
   await new Promise(resolve=>setTimeout(resolve,250));
   expect(vault).toHaveBeenCalledTimes(1);expect(b._lastGroups).toEqual([]);
   expect(b._dropdownInner.textContent).toContain('请选择搜索类型');
   b._selectResultCategory('files');await new Promise(resolve=>setTimeout(resolve,30));
   expect(vault).toHaveBeenCalledTimes(2);expect(b._resultCategory).toBe('files');
   expect(b._lastGroups.filter(group=>group.items.length).map(group=>group.title)).toEqual(['Vault 文件']);
   b._input.value='';b._onInput('');expect(b._isTypeSelectionPending()).toBe(true);
   expect(f.errors).toEqual([]);
  }finally{await f.cleanup();}
 });
}

test('type first invalidates in-flight content when the query changes',async()=>{
 const f=await searchbarFixture({typeFirst:true},'page');
 try{
  let release:()=>void=()=>{};
  const pending=new Promise<void>(resolve=>{release=resolve;});
  const original=f.app.vault.cachedRead;
  spyOn(f.app.vault,'cachedRead').mockImplementation(async file=>{await pending;return original(file);});
  f.bar._input.value='needle';f.bar._onInput('needle');f.bar._selectResultCategory('content');
  f.bar._input.value='Second';f.bar._onInput('Second');release();
  await new Promise(resolve=>setTimeout(resolve,30));
  expect(f.bar._lastGroups).toEqual([]);expect(f.bar._dropdownInner.textContent).toContain('请选择搜索类型');
 }finally{await f.cleanup();}
});

test('pending type selection survives a settings or page session rebuild',async()=>{
 const f=await searchbarFixture({typeFirst:true},'page');
 try{
  const search=spyOn(f.bar,'_searchVault');
  f.bar._input.value='needle';f.bar._onInput('needle');
  const session=f.bar.getSearchSession();expect(session.categoryChosen).toBe(false);
  await f.bar.applySearchSession(session);
  expect(search).not.toHaveBeenCalled();expect(f.bar._isTypeSelectionPending()).toBe(true);
  expect(f.bar._dropdownInner.querySelectorAll('.primecore-type-tile')).toHaveLength(8);
 }finally{await f.cleanup();}
});

test('turning type-first off retains automatic input searches',async()=>{
 const f=await searchbarFixture({typeFirst:false});
 try{
  const search=spyOn(f.bar,'_searchVault');f.bar._input.value='needle';f.bar._onInput('needle');
  await new Promise(resolve=>setTimeout(resolve,250));
  expect(search).toHaveBeenCalledTimes(1);
  expect(f.bar._lastGroups.find(group=>group.title==='内容匹配')?.items).toHaveLength(2);
  expect(f.bar._dropdownInner.querySelector('.primecore-type-grid')).toBeNull();
 }finally{await f.cleanup();}
});

test('global AI selection must be confirmed again after editing or IME composition',async()=>{
 const f=await searchbarFixture({typeFirst:true,defaultMode:'global'});
 try{
  const ai=spyOn(f.bar,'_showAiResults').mockImplementation(()=>{});
  f.bar._input.value='question';f.bar._onInput('question');
  f.bar._selectResultCategory('ai');expect(ai).toHaveBeenCalledTimes(1);
  f.bar._input.dispatchEvent(new f.env.window.Event('compositionstart',{bubbles:true}));
  f.bar._input.value='问题';f.bar._input.dispatchEvent(new f.env.window.Event('compositionend',{bubbles:true}));
  f.bar._input.dispatchEvent(new f.env.window.KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true}));
  await f.bar._doSearch('问题');f.bar._executeSearch();
  expect(ai).toHaveBeenCalledTimes(1);expect(f.bar._isTypeSelectionPending()).toBe(true);
 }finally{await f.cleanup();}
});
