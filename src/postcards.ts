import { DESTINATIONS } from './places';

export const POSTCARDS = DESTINATIONS.map(({ name }) => {
  const file = name.toLowerCase().replace(' ', '-');
  const photo = new URL(`../postcards/${file}.webp`, import.meta.url);
  return `<li><button type="button" class="jp-Jupytour-visit">
    <span class="jp-Jupytour-photo" style="background-image: url('${photo}')"></span><b>${name}</b>
  </button></li>`;
});
