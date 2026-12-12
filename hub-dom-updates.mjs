// Walk ancestors instead of comparing every pair in a large rendering batch.
export function mutationRoots(pending){
 const nodes=new Set([...pending].filter(node=>node.isConnected));
 return [...nodes].filter(node=>{
  for(let parent=node.parentNode;parent;parent=parent.parentNode)if(nodes.has(parent))return false;
  return true;
 });
}
