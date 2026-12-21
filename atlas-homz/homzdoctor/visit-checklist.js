'use strict';
const printChecklist=document.getElementById('print-checklist');
if(printChecklist){printChecklist.hidden=false;printChecklist.addEventListener('click',()=>window.print());}
