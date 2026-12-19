// Account-shell labels only. Never enables any project's medical intake.
export const projectNames=Object.freeze({
  genopedia:'GenoPedia', innovator:'Innovator', customs:'Customs Compass',
  dentaloop:'DentaLoop', procad:'ProCAD', homzdoctor:'HomzDoctor'
});
export const isAtlasTenant=tenant=>typeof tenant==='string'&&Object.hasOwn(projectNames,tenant);
