import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const contexto={window:{}};vm.runInNewContext(fs.readFileSync(new URL('../assets/js/kw-profeco-datos.js',import.meta.url),'utf8'),contexto);const D=contexto.window.kwProfecoDatos;
test('presentacion uniforme sin cambiar identificadores ni datos de origen',()=>{
 assert.equal(D.nombre('JORGE ARTURO GARCÍA HERNÁNDEZ'),'Jorge Arturo García Hernández');
 assert.equal(D.nombre('maria del carmen'),'Maria del Carmen');
 assert.equal(D.direccion('C.P.06720.,'),'C.P. 06720');assert.equal(D.direccion('C P42082..'),'C.P. 42082');
 assert.equal(D.ciudad('de la ciudad de Ciudad de México'),'Ciudad de México');
 assert.equal(D.tituloNotario('Licenciado Lic. Mario Rea Vázquez'),'Lic. Mario Rea Vázquez');
 assert.equal(D.civil({civil:'SOLTERO',genero:'femenino'}),'SOLTERA');
 assert.equal(D.civil({civil:'DIVORCIADO(A)',genero:'femenino'}),'DIVORCIADA');
 assert.equal(D.unir(D.folios('125145 (departamento)\n163192 (estacionamiento)')),'125145 (departamento) y 163192 (estacionamiento)');
 assert.equal(D.precision('37,870,000.00'),true);assert.equal(D.precision('3.999'),false);
});
test('porcentajes independientes sin tolerancia ni complemento automatico',()=>{
 assert.equal(D.pagos('0','100',true),'');assert.equal(D.pagos('33.33','66.67',true),'');
 for(const [a,b] of [['6','100'],['33.33','66.66'],['0',''],['101','0'],['-1','101'],['1.001','98.999']])assert.ok(D.pagos(a,b,true));
});
