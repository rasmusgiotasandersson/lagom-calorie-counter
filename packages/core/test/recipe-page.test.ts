import { describe, expect, it } from 'vitest';
import { isHttpUrl, recipeTextFromHtml } from '../src';

const ld = (o: unknown) => `<html><head><script type="application/ld+json">${JSON.stringify(o)}</script></head><body>x</body></html>`;
const recipe = { '@type': 'Recipe', name: 'Pasta &amp; sås', recipeYield: '4 portioner', recipeIngredient: ['400 g pasta', '2 dl grädde'], recipeInstructions: [{ '@type': 'HowToStep', text: 'Koka pastan.' }, 'Blanda.'] };

describe('recipeTextFromHtml', () => {
  it('formats plain JSON-LD', () => {
    expect(recipeTextFromHtml(ld(recipe))).toBe('Title: Pasta & sås\nServings: 4 portioner\nIngredients:\n400 g pasta\n2 dl grädde\nSteps:\n1. Koka pastan.\n2. Blanda.');
  });
  it('finds the recipe in @graph, in an array and with an @type array', () => {
    expect(recipeTextFromHtml(ld({ '@graph': [{ '@type': 'WebPage' }, recipe] }))).toContain('400 g pasta');
    expect(recipeTextFromHtml(ld([{ '@type': 'Person' }, recipe]))).toContain('400 g pasta');
    expect(recipeTextFromHtml(ld({ ...recipe, '@type': ['Article', 'Recipe'] }))).toContain('Title: Pasta');
  });
  it('takes the yield as number, string or array', () => {
    expect(recipeTextFromHtml(ld({ ...recipe, recipeYield: 4 }))).toContain('Servings: 4\n');
    expect(recipeTextFromHtml(ld({ ...recipe, recipeYield: '4' }))).toContain('Servings: 4\n');
    expect(recipeTextFromHtml(ld({ ...recipe, recipeYield: ['4', '4 portions'] }))).toContain('Servings: 4, 4 portions');
    expect(recipeTextFromHtml(ld({ ...recipe, recipeYield: undefined }))).not.toContain('Servings');
  });
  it('reads HowToSection instructions and a plain string', () => {
    const sec = { ...recipe, recipeInstructions: [{ '@type': 'HowToSection', name: 'Sås', itemListElement: [{ '@type': 'HowToStep', text: 'Hacka.' }, { '@type': 'HowToStep', text: 'Stek.' }] }] };
    expect(recipeTextFromHtml(ld(sec))).toContain('1. Hacka.\n2. Stek.');
    expect(recipeTextFromHtml(ld({ ...recipe, recipeInstructions: 'Gör så.' }))).toContain('1. Gör så.');
  });
  it('skips an invalid JSON block and falls back to the text', () => {
    const html = '<script type="application/ld+json">{ not json</script><body><h1>Soppa</h1><ul><li>2 dl vatten</li><li>1 lök</li></ul></body>';
    expect(recipeTextFromHtml(html)).toBe('Soppa\n2 dl vatten\n1 lök');
  });
  it('uses a later valid block after an invalid one', () => {
    const html = `<script type="application/ld+json">{bad</script>${ld(recipe)}`;
    expect(recipeTextFromHtml(html)).toContain('Title: Pasta');
  });
  it('reads a text-only page without scripts, styles, navigation and with entities decoded', () => {
    const html = `<html><head><title>T</title><style>p{color:red}</style></head><body><nav>Meny</nav><script>var a = "<p>no</p>";</script>
      <h1>Köttbullar &amp; sås</h1><p>1&nbsp;dl &quot;mjölk&quot; &#39;x&#39; &#228; &#xE4; &lt;3</p><div>2 ägg<br>3 msk smör</div><footer>Kontakt</footer></body></html>`;
    expect(recipeTextFromHtml(html)).toBe('Köttbullar & sås\n1 dl "mjölk" \'x\' ä ä <3\n2 ägg\n3 msk smör');
  });
  it('cuts to maxChars, steps first', () => {
    const long = { ...recipe, recipeInstructions: Array.from({ length: 50 }, (_, i) => `Steg nummer ${i} med text`) };
    const out = recipeTextFromHtml(ld(long), 200);
    expect(out.length).toBeLessThanOrEqual(200);
    expect(out).toContain('400 g pasta');
    expect(out).toContain('1. Steg nummer 0');
    expect(recipeTextFromHtml(`<p>${'a'.repeat(500)}</p>`, 100)).toHaveLength(100);
  });
});

describe('isHttpUrl', () => {
  it('accepts http and https addresses with a host, trimmed', () => {
    expect(isHttpUrl('https://example.com/recept?id=1')).toBe(true);
    expect(isHttpUrl('  http://example.com ')).toBe(true);
  });
  it('rejects anything else', () => {
    for (const s of ['', 'example.com', 'ftp://example.com', 'https://', 'https:///x', 'javascript:alert(1)', 'https://a b.com', 'see https://example.com']) expect(isHttpUrl(s)).toBe(false);
  });
});
