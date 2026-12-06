// Alta de juegos normales. Ejecutar desde el menú de la hoja, nunca desde doGet.
function onOpen() {
  SpreadsheetApp.getUi().createMenu('🐾 Liga Senna')
    .addItem('Crear juego desde Juegos', 'crearJuegoSenna').addToUi();
}
function crearJuegoSenna() {
  const ui = SpreadsheetApp.getUi(), ss = SpreadsheetApp.getActive();
  const cfg = ss.getSheetByName('Juegos');
  if (ss.getActiveSheet().getName() !== 'Juegos') { ui.alert('Selecciona la fila del juego en Juegos.'); return; }
  const fila = ss.getActiveRange().getRow();
  if (fila < 8 || fila > 101) { ui.alert('Usa una fila nueva entre 8 y 101.'); return; }
  const [nombre,...puntos] = cfg.getRange(fila,1,1,5).getValues()[0];
  const [modo, evaluar] = cfg.getRange(fila,12,1,2).getValues()[0];
  const modos = ['Mayor marcador','Menor marcador','Solo ganador (mayor)','Solo ganador (menor)'];
  if (typeof nombre !== 'string' || !nombre.trim() || nombre !== nombre.trim() || /[\[\]:*?\/\\'"]/.test(nombre) || nombre.length > 80 || ss.getSheetByName(nombre) || !modos.includes(modo) || !['Sí','No'].includes(evaluar) || puntos.some(p=>p!=='' && (typeof p!=='number'||p<0)) || !(puntos[0]>0)) { ui.alert('Revisa nombre único, puntos positivos de victoria, modo y rendimiento Sí/No. Evita caracteres especiales.'); return; }
  if (cfg.getRange('A2:A101').getValues().flat().filter(x=>String(x).toLowerCase()===nombre.toLowerCase()).length!==1) { ui.alert('Nombre duplicado.'); return; }
  if (modo.startsWith('Solo ganador') && puntos.slice(1).some(x=>Number(x)>0)) { ui.alert('Solo ganador: deja los demás puntos vacíos o a cero.'); return; }
  if (ui.alert('Crear '+nombre+' con 166 filas de registro y ampliar clasificaciones. Haz antes una copia de seguridad de la hoja. ¿Continuar?',ui.ButtonSet.YES_NO)!==ui.Button.YES) return;
  const lock=LockService.getDocumentLock(); lock.waitLock(30000);
  try {
    cfg.getRange(fila,15).setValue('En preparación');
    const p=ss.getSheetByName('Partidas'), fin=p.getMaxRows(), n=166, inicio=fin+1, nuevoFin=fin+n;
    const h=ss.getSheetByName('Catan').copyTo(ss).setName(nombre);
    h.showRows(2,n); h.getRange(2,2,h.getMaxRows()-1,11).clearContent();
    h.getRange(2,1,h.getMaxRows()-1,1).clearContent();
    h.getRange(2,13,h.getMaxRows()-1,8).clearContent();
    h.getRange(2,1,n,20).clearDataValidations();
    h.getRange(2,2,n,1).setNumberFormat('dd/mm/yyyy').setDataValidation(SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build());
    h.getRange(2,3,n,6).setDataValidation(SpreadsheetApp.newDataValidation().requireNumberBetween(-1e12,1e12).setAllowInvalid(false).build());
    if(h.getMaxRows()>n+1) h.hideRows(n+2,h.getMaxRows()-n-1);
    const ref="'"+nombre+"'", modoRef='Juegos!$L$'+fila, evalRef='Juegos!$M$'+fila, pts='Juegos!$B$'+fila+':$E$'+fila;
    const solo='LEFT('+modoRef+',12)="Solo ganador"', menor='REGEXMATCH('+modoRef+',"Menor|menor")';
    const rank=(range,cell)=>'IF('+menor+',COUNTIF('+range+'," <"&'+cell+'),COUNTIF('+range+',">"&'+cell+'))+1';
    // El criterio de menor no lleva espacios.
    const rk=(range,cell)=>rank(range,cell).replace('" <"','"<"');
    const juego=[], central=[];
    for(let i=0;i<n;i++){
      const a=i+2,b=inicio+i, rr='$C'+a+':$H'+a, sr=ref+'!C'+a+':H'+a;
      const bolsa='IF('+solo+',Juegos!$B$'+fila+',SUM('+pts+'))';
      const valid='AND(ISNUMBER('+ref+'!B'+a+'),COUNT('+sr+')>=2,COUNTA('+sr+')=COUNT('+sr+'))';
      const lista=k=>'IFERROR(TEXTJOIN(", ",TRUE,FILTER('+ref+'!$C$1:$H$1,ISNUMBER('+sr+'),ARRAYFORMULA('+rk(sr,sr)+')='+k+')),"")';
      const z=Array(19).fill('');
      z[0]='=IF('+valid+','+ref+'!B'+a+',"")'; z[1]='=IF(A'+b+'="","","'+nombre+'")';
      for(let j=0;j<6;j++)z[2+j]='=AND(B'+b+'<>"",ISNUMBER('+ref+'!'+String.fromCharCode(67+j)+a+'))';
      z[9]='=S'+b; for(let k=2;k<=4;k++)z[8+k]='=IF(OR(B'+b+'="",'+solo+'),"",'+lista(k)+')';
      z[14]='=IF(B'+b+'="","",TEXTJOIN(",",TRUE,FILTER($C$1:$H$1,C'+b+':H'+b+')))';z[15]='=IF(B'+b+'="","",COUNT('+sr+'))';
      z[16]='=IF(B'+b+'="","",Juegos!$B$'+fila+')';z[17]='=IF(B'+b+'="","","OK")';z[18]='=IF(B'+b+'="","",'+lista(1)+')';central.push(z);
      const scores=[];
      for(let j=0;j<6;j++){
        const c=String.fromCharCode(67+j)+a, pos='('+rk(rr,c)+')', tie='COUNTIF('+rr+','+c+')', cnt='COUNT('+rr+')';
        const pw='IF('+solo+',IF('+pos+'=1,1/'+tie+',0),IFERROR(SUMPRODUCT('+pts+',--(COLUMN(Juegos!$B$1:$E$1)-1>='+pos+'),--(COLUMN(Juegos!$B$1:$E$1)-1<'+pos+'+'+tie+'))/'+tie+'/SUMPRODUCT('+pts+',--(COLUMN(Juegos!$B$1:$E$1)-1<='+cnt+')),1/'+cnt+'))';
        const lo='MIN(0,MIN('+rr+'))', hi='MAX(0,MAX('+rr+'))';
        const share='IF('+menor+',IFERROR(('+hi+'-'+c+')/('+cnt+'*'+hi+'-SUM('+rr+')),1/'+cnt+'),IFERROR(('+c+'-'+lo+')/(SUM('+rr+')-'+cnt+'*'+lo+'),1/'+cnt+'))';
        scores.push('=IF(OR($M'+a+'<>"OK",'+evalRef+'="No",NOT(ISNUMBER('+c+')),$T'+a+'<=0),"",$T'+a+'*(Juegos!$G$7*'+pw+'+(1-Juegos!$G$7)*'+share+'))');
      }
      juego.push(['=IF(B'+a+'="","",'+b+')','=IF(B'+a+'="","",IF(Partidas!R'+b+'="OK","OK","REVISAR"))',...scores,'=IF(B'+a+'="","",'+bolsa+')']);
    }
    p.insertRowsAfter(fin,n);
    p.getRange(inicio,1,n,19).setValues(central);
    p.getRange(inicio,1,n,1).setNumberFormat('dd/mm/yyyy');
    h.getRange(2,1,n,1).setFormulas(juego.map(x=>[x[0]]));
    h.getRange(2,13,n,8).setFormulas(juego.map(x=>x.slice(1)));
    // Ampliar exclusivamente referencias a Partidas en las fórmulas ya existentes.
    const tabs=['Ranking','Por juego','Ranking de jornada','Resumen de jornada','Historial de partidas','Bang! estadísticas'];
    const pat=/((?:'Partidas'|Partidas)!\$?[A-Z]+\$?\d+:\$?[A-Z]+\$?)(\d+)/g;
    for(const t of tabs){
      const sh=ss.getSheetByName(t);
      if(t==='Historial de partidas' && sh.getMaxRows()<nuevoFin)sh.insertRowsAfter(sh.getMaxRows(),nuevoFin-sh.getMaxRows());
      const g=sh.getDataRange(), fs=g.getFormulas();
      for(let i=0;i<fs.length;i++)for(let j=0;j<fs[i].length;j++){
        const old=fs[i][j]; if(!old)continue;
        const f=old.replace(pat,(m,a,b)=>Number(b)===fin?a+nuevoFin:m)
          .replace(/,--\(Partidas!\$B\$2:\$B\$\d+="Terraforming Mars"\)/g,'');
        if(f!==old)sh.getRange(i+1,j+1).setFormula(f);
      }
    }
    const rend=ss.getSheetByName('Ranking rendimiento'), jornada=ss.getSheetByName('Ranking de jornada'), resumen=ss.getSheetByName('Resumen de jornada'), pj=ss.getSheetByName('Rendimiento por juego');
    const col=pj.getLastColumn()+1;if(col>pj.getMaxColumns())pj.insertColumnAfter(pj.getMaxColumns());
    pj.getRange(1,col).setValue(nombre);
    for(let j=0;j<6;j++){
      const c=String.fromCharCode(78+j), range=ref+'!'+c+'2:'+c+(n+1), dates=ref+'!$B$2:$B$'+(n+1), r=j+2, d=j+7;
      const add=(sh,cell,expr)=>{const a=sh.getRange(cell),f=a.getFormula();if(!f)throw Error('Falta fórmula '+sh.getName()+' '+cell);a.setFormula('=('+f.slice(1)+')+'+expr);};
      add(rend,'B'+r,'COUNT('+range+')');add(rend,'C'+r,'SUM('+range+')');
      add(jornada,'T'+d,'SUMPRODUCT(--('+dates+'>=$B$2),--('+dates+'<=$D$2),--ISNUMBER('+range+'))');
      add(jornada,'U'+d,'SUMIFS('+range+','+dates+',">="&$B$2,'+dates+',"<="&$D$2)');
      add(resumen,'M'+d,'SUMIFS('+range+','+dates+',">="&$G$2,'+dates+',"<="&$G$2)');
      pj.getRange(r,col).setFormula('=SUM('+range+')');
    }
    ss.getSheetByName('Por juego').getRange('B1').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(cfg.getRange('A2:A101'),true).setAllowInvalid(false).build());
    cfg.getRange(fila,14,1,2).setValues([[nombre,'Existente']]);
    SpreadsheetApp.flush();CacheService.getScriptCache().remove('marcador');
    ui.alert('Juego creado. Comprueba los rankings y registra una partida de prueba en una copia antes de usarlo.');
  } catch(e) { cfg.getRange(fila,15).setValue('REVISAR: '+e.message); throw e; }
  finally {lock.releaseLock();}
}
