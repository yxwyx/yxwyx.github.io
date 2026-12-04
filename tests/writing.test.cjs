const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');

const build = process.env.SITE_BUILD_DIR || path.join(__dirname, '..', '_site');
function page(file) {
  return new JSDOM(fs.readFileSync(path.join(build, file), 'utf8')).window.document;
}

test('writing is browsable from the generated homepage and archive without running JavaScript', () => {
  const home = page('index.html');
  const archive = page('musings.html');
  const articles = [...archive.querySelectorAll('main .essay-link')].map(a => a.getAttribute('href'));
  assert(articles.length > 0);
  assert.deepEqual([...home.querySelectorAll('main .essay-link')].map(a => a.getAttribute('href')), articles);
  const documents = [home, archive];
  for (const url of articles) {
    const doc = page(path.join(url, 'index.html'));
    assert(doc.querySelector('main article h1').textContent.trim());
    assert(doc.querySelectorAll('main article .prose p').length);
    assert.equal(new URL(doc.querySelector('link[rel=canonical]').href).pathname, url);
    assert.equal(doc.querySelector('meta[property="og:type"]').content, 'article');
    documents.push(doc);
  }
  for (const doc of documents) {
    assert.equal(doc.querySelector('body > header').textContent.trim(), 'Terminal');
    assert.deepEqual(
      [...doc.querySelectorAll('body > header a, body > footer a, .essay > footer a')].map(a => a.getAttribute('href')),
      ['/terminal/']
    );
    assert(!doc.querySelector('#command-form'));
    doc.defaultView.close();
  }
});
