// Measure painted outline bounds with librsvg; no display or local server.
import Gio from 'gi://Gio';
import Rsvg from 'gi://Rsvg?version=2.0';
const data = JSON.parse(new TextDecoder().decode(Gio.File.new_for_path(ARGV[0]).load_contents(null)[1]));
const bounds = data.map(([path, [sx,sy,tx,ty]]) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000"><path id="glyph" d="${path}" transform="matrix(${sx} 0 0 ${sy} ${tx} ${ty})"/></svg>`;
  const handle = Rsvg.Handle.new_from_data(new TextEncoder().encode(svg));
  const [,ink] = handle.get_geometry_for_layer('#glyph',new Rsvg.Rectangle({x:0,y:0,width:1000,height:1000}));
  return [ink.x,ink.y,ink.width,ink.height];
});
print(JSON.stringify(bounds));
