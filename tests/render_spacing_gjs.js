// Render side-by-side preview/native LaTeX artifacts without a browser.
import Gio from 'gi://Gio';
import Rsvg from 'gi://Rsvg?version=2.0';
import Cairo from 'cairo';
const directory=ARGV[0] || '/tmp/gloss-spacing-comparison';
const allReports=JSON.parse(new TextDecoder().decode(Gio.File.new_for_path(directory+'/results.json').load_contents(null)[1]));
const reports=ARGV[1]?allReports.filter(r=>new RegExp(ARGV[1]).test(r.name)):allReports;
const rowHeight=290;
const surface=new Cairo.ImageSurface(Cairo.Format.ARGB32,1200,reports.length*rowHeight+45);
const ctx=new Cairo.Context(surface);
ctx.setSourceRGB(1,1,1);ctx.paint();ctx.setSourceRGB(.12,.15,.2);
ctx.selectFontFace('sans-serif',Cairo.FontSlant.NORMAL,Cairo.FontWeight.NORMAL);ctx.setFontSize(17);
ctx.moveTo(25,25);ctx.showText('App visualization');ctx.moveTo(625,25);ctx.showText('Compiled LaTeX');
for (let i=0;i<reports.length;i++) {
 const name=reports[i].name;
 ctx.setSourceRGB(.35,.38,.42);ctx.setFontSize(12);ctx.moveTo(25,55+i*rowHeight);ctx.showText(name);
 for (const [column,file] of ['preview.svg','latex.svg'].entries()) {
  const svg=Rsvg.Handle.new_from_file(directory+'/'+name+'/'+file);
  ctx.save();ctx.translate(column*600,65+i*rowHeight);
  svg.render_document(ctx,new Rsvg.Rectangle({x:0,y:0,width:600,height:240}));ctx.restore();
 }
}
surface.writeToPNG(directory+'/comparison.png');
print(directory+'/comparison.png');
