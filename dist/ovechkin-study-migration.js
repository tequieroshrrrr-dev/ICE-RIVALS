// Compatibility entry point. Opening the editor must never replace a saved
// scan with an unapproved artist study. Study previews are explicit actions.
export async function migrateOvechkinStudy({result}){
 return result;
}
