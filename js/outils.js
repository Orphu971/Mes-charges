// Petites fonctions communes aux deux pages.
export const $ = (id) => document.getElementById(id);

export const aujourdhui = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

export const enSaisie = (centimes) => String(centimes / 100).includes('.')
  ? (centimes / 100).toFixed(2).replace('.', ',') : String(centimes / 100);

export const element = (balise, classe, texte = '') => {
  const e = document.createElement(balise);
  e.className = classe;
  e.textContent = texte;
  return e;
};

export const motLePlusLong = (nom) => Math.max(...nom.split(/\s+/).map((m) => m.length));
