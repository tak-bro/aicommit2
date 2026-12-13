import { OUT_DIR, buildSite } from './build-site.js';

buildSite(process.cwd())
    .then(pages => console.log(`docs:build wrote ${pages.length} pages to ${OUT_DIR}/`))
    .catch(error => {
        console.error(error);
        process.exitCode = 1;
    });
