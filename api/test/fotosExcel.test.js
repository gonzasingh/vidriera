import assert from 'node:assert/strict'
import test from 'node:test'
import { ubicarFotos } from '../../compartido/fotosExcel.js'

const lector = (archivos) => (ruta) => archivos[ruta] ?? null

const LIBRO = {
  'xl/workbook.xml':
    '<workbook xmlns:r="r"><sheets><sheet name="Productos" sheetId="1" r:id="rId1"/><sheet name="Otra" sheetId="2" r:id="rId2"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels':
    '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>',
}

test('ubica las fotos pegadas sobre las celdas en la fila de cada producto', () => {
  const ancla = (fila, columna, rId, prefijo = '') =>
    `<${prefijo}twoCellAnchor><${prefijo}from><${prefijo}col>${columna}</${prefijo}col><${prefijo}colOff>0</${prefijo}colOff><${prefijo}row>${fila}</${prefijo}row><${prefijo}rowOff>0</${prefijo}rowOff></${prefijo}from><${prefijo}to><${prefijo}col>${columna}</${prefijo}col><${prefijo}row>${fila}</${prefijo}row></${prefijo}to><${prefijo}pic><${prefijo}blipFill><a:blip r:embed="${rId}"/></${prefijo}blipFill></${prefijo}pic></${prefijo}twoCellAnchor>`
  const fotos = ubicarFotos(
    lector({
      ...LIBRO,
      'xl/worksheets/sheet1.xml':
        '<worksheet><sheetData/><drawing r:id="rId9"/><legacyDrawing r:id="rId8"/></worksheet>',
      'xl/worksheets/_rels/sheet1.xml.rels':
        '<Relationships><Relationship Id="rId9" Target="../drawings/drawing1.xml"/><Relationship Id="rId8" Target="../drawings/vml1.vml"/></Relationships>',
      'xl/drawings/drawing1.xml': `<wsDr>${ancla(5, 3, 'rId2')}${ancla(4, 0, 'rId1')}</wsDr><xdr:wsDr>${ancla(5, 0, 'rId3', 'xdr:')}<xdr:oneCellAnchor><xdr:from><xdr:col>1</xdr:col><xdr:row>0</xdr:row></xdr:from><xdr:pic><xdr:blipFill><a:blip r:embed="rId4"><a:extLst/></a:blip></xdr:blipFill></xdr:pic></xdr:oneCellAnchor></xdr:wsDr>`,
      'xl/drawings/_rels/drawing1.xml.rels':
        '<Relationships><Relationship Id="rId1" Target="../media/image1.jpeg"/><Relationship Id="rId2" Target="/xl/media/image2.png"/><Relationship Id="rId3" Target="../media/image3.jpeg"/><Relationship Id="rId4" Target="../media/logo.png"/></Relationships>',
    }),
  )
  assert.deepEqual(fotos, [
    { fila: 1, columna: 1, ruta: 'xl/media/logo.png' },
    { fila: 5, columna: 0, ruta: 'xl/media/image1.jpeg' },
    { fila: 6, columna: 0, ruta: 'xl/media/image3.jpeg' },
    { fila: 6, columna: 3, ruta: 'xl/media/image2.png' },
  ])
})

test('ubica las fotos puestas adentro de la celda', () => {
  const fotos = ubicarFotos(
    lector({
      ...LIBRO,
      'xl/worksheets/sheet1.xml':
        '<worksheet><sheetData><row r="2"><c r="A2" t="e" vm="2"><v>#VALUE!</v></c><c r="B2" t="s"><v>0</v></c></row><row r="3"><c r="A3" t="e" vm="1"><v>#VALUE!</v></c></row></sheetData></worksheet>',
      'xl/metadata.xml':
        '<metadata xmlns:xlrd="x"><metadataTypes count="1"><metadataType name="XLRICHVALUE"/></metadataTypes><futureMetadata name="XLRICHVALUE" count="2"><bk><extLst><ext uri="u"><xlrd:rvb i="0"/></ext></extLst></bk><bk><extLst><ext uri="u"><xlrd:rvb i="1"/></ext></extLst></bk></futureMetadata><valueMetadata count="2"><bk><rc t="1" v="0"/></bk><bk><rc t="1" v="1"/></bk></valueMetadata></metadata>',
      'xl/richData/rdrichvaluestructure.xml':
        '<rvStructures count="1"><s t="_localImage"><k n="_rvRel:LocalImageIdentifier" t="i"/><k n="CalcOrigin" t="i"/></s></rvStructures>',
      'xl/richData/rdrichvalue.xml':
        '<rvData count="2"><rv s="0"><v>1</v><v>5</v></rv><rv s="0"><v>0</v><v>5</v></rv></rvData>',
      'xl/richData/richValueRel.xml': '<richValueRels xmlns:r="r"><rel r:id="rId1"/><rel r:id="rId2"/></richValueRels>',
      'xl/richData/_rels/richValueRel.xml.rels':
        '<Relationships><Relationship Id="rId1" Target="../media/image1.png"/><Relationship Id="rId2" Target="../media/image2.jpeg"/></Relationships>',
    }),
  )
  assert.deepEqual(fotos, [
    { fila: 2, columna: 0, ruta: 'xl/media/image1.png' },
    { fila: 3, columna: 0, ruta: 'xl/media/image2.jpeg' },
  ])
})

test('una planilla sin fotos no devuelve ninguna', () => {
  assert.deepEqual(ubicarFotos(lector({ ...LIBRO, 'xl/worksheets/sheet1.xml': '<worksheet/>' })), [])
  assert.deepEqual(ubicarFotos(lector({})), [])
})
