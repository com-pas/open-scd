import { expect } from '@open-wc/testing';
import { restore, stub } from 'sinon';

import {
  customerBrandingUrl,
  loadCustomerBranding,
  parseCustomerBranding,
} from '../../src/addons/customer-branding.js';

beforeEach(() => stub(console, 'warn'));
afterEach(() => restore());

describe('parseCustomerBranding', () => {
  it('resolves a same-origin logo against the document base URL', () => {
    expect(
      parseCustomerBranding({ logo: { src: 'branding/logo.svg', alt: 'ACME' } })
    ).to.deep.equal({
      logo: {
        src: new URL('branding/logo.svg', document.baseURI).href,
        alt: 'ACME',
      },
    });
  });

  it('defaults a missing alt text to an empty string', () => {
    expect(
      parseCustomerBranding({ logo: { src: '/logo.svg' } }).logo?.alt
    ).to.equal('');
  });

  it('resolves relative paths within a deployment below the server root', () => {
    stub(document, 'baseURI').value(`${location.origin}/preview/pr-194/`);
    expect(
      parseCustomerBranding({
        logo: { src: 'branding/logo.svg' },
        futureSetting: true,
      }).logo?.src
    ).to.equal(`${location.origin}/preview/pr-194/branding/logo.svg`);
    expect(
      parseCustomerBranding({ logo: { src: '/branding/logo.svg' } }).logo?.src
    ).to.equal(`${location.origin}/branding/logo.svg`);
  });

  [
    'https://example.org/logo.svg',
    `${location.origin}/logo.svg`,
    '//example.org/logo.svg',
    `//${location.host}/logo.svg`,
    '/\\example.org/logo.svg',
    'data:image/svg+xml,<svg/>',
    'javascript:alert(1)',
    `blob:${location.origin}/logo.svg`,
    `ht\ttps://${location.host}/logo.svg`,
    `\u0000//${location.host}/logo.svg`,
  ].forEach(src =>
    it(`rejects the unsupported logo URL ${JSON.stringify(src)}`, () => {
      expect(parseCustomerBranding({ logo: { src } })).to.deep.equal({});
    })
  );

  it('rejects a path that resolves to another origin through the base URL', () => {
    stub(document, 'baseURI').value('https://example.org/preview/');
    expect(parseCustomerBranding({ logo: { src: 'logo.svg' } })).to.deep.equal(
      {}
    );
  });

  [
    null,
    [],
    'logo',
    { logo: null },
    { logo: { src: 42 } },
    { logo: { src: '' } },
    { logo: { src: '   ' } },
  ].forEach(config =>
    it(`ignores the invalid config ${JSON.stringify(config)}`, () => {
      expect(parseCustomerBranding(config)).to.deep.equal({});
    })
  );
});

describe('loadCustomerBranding', () => {
  it('fetches the config relative to the document base URL', async () => {
    const fetch = stub(window, 'fetch').resolves(
      new Response(JSON.stringify({ logo: { src: '/logo.svg' } }))
    );

    const branding = await loadCustomerBranding();

    expect(fetch).to.have.been.calledOnceWith(customerBrandingUrl);
    expect(branding.logo?.src).to.equal(
      new URL('/logo.svg', document.baseURI).href
    );
  });

  it('returns no branding for a missing config', async () => {
    stub(window, 'fetch').resolves(new Response('', { status: 404 }));
    expect(await loadCustomerBranding()).to.deep.equal({});
    expect(console.warn).not.to.have.been.called;
  });

  it('reports an unsuccessful configuration request', async () => {
    stub(window, 'fetch').resolves(new Response('', { status: 500 }));
    expect(await loadCustomerBranding()).to.deep.equal({});
    expect(console.warn).to.have.been.calledOnceWith(
      'Ignoring customer branding: configuration request failed (500).'
    );
  });

  it('accepts an empty configuration without warnings', async () => {
    stub(window, 'fetch').resolves(new Response('{}'));
    expect(await loadCustomerBranding()).to.deep.equal({});
    expect(console.warn).not.to.have.been.called;
  });

  it('returns no branding for invalid JSON', async () => {
    stub(window, 'fetch').resolves(new Response('{'));
    expect(await loadCustomerBranding()).to.deep.equal({});
    expect(console.warn).to.have.been.calledOnce;
  });

  it('returns no branding when the request fails', async () => {
    stub(window, 'fetch').rejects(new TypeError('Failed to fetch'));
    expect(await loadCustomerBranding()).to.deep.equal({});
    expect(console.warn).to.have.been.calledOnce;
  });
});
