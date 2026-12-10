import Gio from 'gi://Gio';
import Rsvg from 'gi://Rsvg?version=2.0';
const ids=JSON.parse(new TextDecoder().decode(Gio.File.new_for_path(ARGV[1]).load_contents(null)[1]));
const handle=Rsvg.Handle.new_from_file(ARGV[0]);
const viewport=new Rsvg.Rectangle({x:0,y:0,width:1000,height:1000});
const result={};
for (const id of ids) {
  const [,ink]=handle.get_geometry_for_layer('#'+id,viewport);
  result[id]=[ink.x,ink.y,ink.x+ink.width,ink.y+ink.height];
}
print(JSON.stringify(result));
