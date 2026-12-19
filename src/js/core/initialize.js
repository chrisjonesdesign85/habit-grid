setInterval(checkIdle,1000);document.addEventListener('visibilitychange',()=>{if(document.hidden&&journalDirty&&!workspaceLinking&&!workspaceLocking)flushJournal();checkIdle()});showView('overview');

render();
updateOverview();

(async()=>{if(liveMode)return;try{let saved=await dbOp(false);if(saved?.handle&&!handle){handle=saved.handle;baseline=saved.baseline;dirty=snapshot()!==baseline;showLink();await sync()}}catch(e){status('No remembered link available. Create or link a Drive data file.')}})();

