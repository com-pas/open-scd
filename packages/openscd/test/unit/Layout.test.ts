import { expect, fixture, html, nextFrame, waitUntil } from '@open-wc/testing';
import { restore, stub } from 'sinon';
import { TabBar } from '@material/mwc-tab-bar';
import { XMLEditor } from '@openscd/oscd-editor';

import { OscdLayout } from '../../src/addons/Layout.js';
import { OscdMenuTabs } from '../../src/addons/menu-tabs/menu-tabs.js';
import { Plugin } from '../../src/plugin.js';

describe('OscdLayout editor selection', () => {
  let element: OscdLayout;

  const firstEditor: Plugin = {
    name: 'First editor',
    src: '/first-editor.js',
    kind: 'editor',
    active: true,
    requireDoc: true,
    content: { tag: 'test-first-editor' },
  };
  const secondEditor: Plugin = {
    ...firstEditor,
    name: 'Second editor',
    src: '/second-editor.js',
    content: { tag: 'test-second-editor' },
  };

  beforeEach(async () => {
    expect(customElements.get('oscd-layout')).to.equal(OscdLayout);
    const host = Object.assign(new EventTarget(), {
      storedPlugins: [],
      docs: {},
      locale: 'en',
    });
    element = await fixture<OscdLayout>(html`
      <oscd-layout
        .host=${host}
        .editor=${new XMLEditor()}
        .doc=${new DOMParser().parseFromString('<SCL/>', 'application/xml')}
      ></oscd-layout>
    `);
  });

  it('renders the only enabled editor without a tab activation event', async () => {
    element.plugins = [firstEditor];
    await element.updateComplete;

    expect(element.activeEditor).to.equal(firstEditor);
    expect(element.shadowRoot!.querySelector('test-first-editor')).to.exist;
  });

  it('selects the remaining editor when the selected editor is disabled', async () => {
    element.plugins = [firstEditor, secondEditor];
    element.activeEditor = firstEditor;
    await element.updateComplete;

    element.plugins = [{ ...firstEditor, active: false }, secondEditor];
    await element.updateComplete;

    expect(element.activeEditor).to.equal(secondEditor);
    expect(element.shadowRoot!.querySelector('test-second-editor')).to.exist;
    expect(element.shadowRoot!.querySelector('test-first-editor')).not.to.exist;
  });

  it('preserves the selected editor and refreshes its configuration', async () => {
    element.plugins = [firstEditor, secondEditor];
    await element.updateComplete;
    element.activeEditor = secondEditor;
    await element.updateComplete;

    const updatedEditor = { ...secondEditor };
    element.plugins = [firstEditor, updatedEditor];
    await element.updateComplete;

    expect(element.activeEditor).to.equal(updatedEditor);
    expect(element.shadowRoot!.querySelector('test-second-editor')).to.exist;
  });

  it('renders a document-dependent editor only while a document is open', async () => {
    element.doc = null;
    element.plugins = [firstEditor];
    await element.updateComplete;

    expect(element.activeEditor).to.be.undefined;
    expect(element.shadowRoot!.querySelector('test-first-editor')).not.to.exist;

    element.doc = new DOMParser().parseFromString('<SCL/>', 'application/xml');
    await element.updateComplete;

    expect(element.activeEditor).to.equal(firstEditor);
    expect(element.shadowRoot!.querySelector('test-first-editor')).to.exist;

    element.doc = null;
    await element.updateComplete;

    expect(element.activeEditor).to.be.undefined;
    expect(element.shadowRoot!.querySelector('test-first-editor')).not.to.exist;
  });

  it('renders an editor that does not require a document without one', async () => {
    const editor = { ...firstEditor, requireDoc: false };
    element.doc = null;
    element.plugins = [editor];
    await element.updateComplete;

    expect(element.activeEditor).to.equal(editor);
    expect(element.shadowRoot!.querySelector('test-first-editor')).to.exist;
  });

  it('ignores a delayed tab activation for a disabled editor', async () => {
    element.plugins = [firstEditor, secondEditor];
    await element.updateComplete;
    const tabs = element.shadowRoot!.querySelector('oscd-menu-tabs')!;

    element.plugins = [{ ...firstEditor, active: false }, secondEditor];
    await element.updateComplete;
    tabs.dispatchEvent(
      new CustomEvent('oscd-editor-tab-activated', {
        detail: { editor: firstEditor },
      })
    );
    await element.updateComplete;

    expect(element.activeEditor).to.equal(secondEditor);
    expect(element.shadowRoot!.querySelector('test-first-editor')).not.to.exist;
    expect(element.shadowRoot!.querySelector('test-second-editor')).to.exist;
  });

  it('clears disabled editors and allows switching after they are enabled again', async () => {
    element.plugins = [firstEditor, secondEditor];
    element.activeEditor = firstEditor;
    await element.updateComplete;

    element.plugins = [{ ...firstEditor, active: false }, secondEditor];
    await element.updateComplete;

    element.plugins = [
      { ...firstEditor, active: false },
      { ...secondEditor, active: false },
    ];
    await element.updateComplete;
    await waitUntil(() => element.activeEditor === undefined);

    expect(element.shadowRoot!.querySelector('test-first-editor')).not.to.exist;
    expect(element.shadowRoot!.querySelector('test-second-editor')).not.to
      .exist;

    element.plugins = [firstEditor, secondEditor];
    await element.updateComplete;
    const tabs =
      element.shadowRoot!.querySelector<OscdMenuTabs>('oscd-menu-tabs')!;
    await tabs.updateComplete;
    await tabs.shadowRoot!.querySelector<TabBar>('mwc-tab-bar')!.updateComplete;
    const editorTabs =
      tabs.shadowRoot!.querySelectorAll<HTMLElement>('mwc-tab');
    editorTabs[1].click();
    await waitUntil(() => element.activeEditor === secondEditor);

    expect(element.shadowRoot!.querySelector('test-first-editor')).not.to.exist;
    expect(element.shadowRoot!.querySelector('test-second-editor')).to.exist;
  });
});

describe('OscdLayout customer logo', () => {
  const logoPath = '/test/testfiles/customer-logo.svg';

  class UserLayout extends OscdLayout {
    username = '';

    protected renderActionItems() {
      return this.componentHtml`
        <span slot="actionItems">Logged in as ${this.username}</span>
        ${super.renderActionItems()}
      `;
    }
  }
  customElements.define('test-user-layout', UserLayout);

  beforeEach(() => stub(console, 'warn'));
  afterEach(() => restore());

  async function renderLayout(
    config: unknown,
    username?: string
  ): Promise<OscdLayout> {
    const fetch = stub(window, 'fetch').resolves(
      new Response(JSON.stringify(config))
    );
    const host = Object.assign(new EventTarget(), { storedPlugins: [] });
    const editor = new XMLEditor();
    const element = await fixture<OscdLayout>(
      username === undefined
        ? html`<oscd-layout .host=${host} .editor=${editor}></oscd-layout>`
        : html`<test-user-layout
            .host=${host}
            .editor=${editor}
            .username=${username}
          ></test-user-layout>`
    );
    await waitUntil(() => fetch.called);
    return element;
  }

  const logo = (element: OscdLayout) =>
    element.shadowRoot!.querySelector<HTMLImageElement>('#logo');
  const appBar = (element: OscdLayout) =>
    element.shadowRoot!.querySelector<HTMLElement>('header.app-bar')!;

  /** Short names sit on the header center. Longer names slide until they meet
   * the logo or the actions, and only then ellipsize across that gap. */
  function expectTitlePlacement(header: HTMLElement, title: HTMLElement): void {
    const headerRect = header.getBoundingClientRect();
    const titleRect = title.getBoundingClientRect();
    const start = header
      .querySelector('.app-bar-start')!
      .getBoundingClientRect();
    const end = header.querySelector('.app-bar-end')!.getBoundingClientRect();
    expect(titleRect.width).to.be.greaterThan(0);
    expect(titleRect.left).to.be.at.least(start.right - 1);
    expect(titleRect.right).to.be.at.most(end.left + 1);

    const gap = end.left - start.right;
    if (title.scrollWidth > gap + 1) {
      expect(title.scrollWidth).to.be.greaterThan(title.clientWidth + 1);
      expect(titleRect.left).to.be.closeTo(start.right, 1);
      expect(titleRect.right).to.be.closeTo(end.left, 1);
      return;
    }

    expect(title.scrollWidth).to.be.at.most(title.clientWidth + 1);
    const expectedLeft = Math.min(
      Math.max(
        start.right,
        headerRect.left + (headerRect.width - titleRect.width) / 2
      ),
      end.left - titleRect.width
    );
    expect(titleRect.left).to.be.closeTo(expectedLeft, 1);
  }

  it('keeps the default header without a logo', async () => {
    const element = await renderLayout({});
    await nextFrame();

    expect(logo(element)).not.to.exist;
    expect(appBar(element).classList.contains('has-logo')).to.be.false;
  });

  it('renders the configured logo and centers the title', async () => {
    const element = await renderLayout({
      logo: { src: logoPath, alt: 'ACME' },
    });
    await waitUntil(() => logo(element)?.naturalWidth);

    expect(logo(element)).to.have.attribute(
      'src',
      new URL(logoPath, location.origin).href
    );
    expect(logo(element)).to.have.attribute('alt', 'ACME');
    expect(appBar(element).classList.contains('has-logo')).to.be.true;
    expect(element.shadowRoot!.querySelector('#title')).to.have.class(
      'app-bar-title'
    );
  });

  it('restores the default header when the logo fails to load', async () => {
    const element = await renderLayout({ logo: { src: logoPath } });
    await waitUntil(() => logo(element));

    logo(element)!.dispatchEvent(new Event('error'));
    await element.updateComplete;

    expect(logo(element)).not.to.exist;
    expect(appBar(element).classList.contains('has-logo')).to.be.false;
    expect(console.warn).to.have.been.calledOnce;
  });

  it('does not reload the configuration when reconnected', async () => {
    const element = await renderLayout({ logo: { src: logoPath } });
    await waitUntil(() => logo(element));
    const parent = element.parentElement!;
    element.remove();
    parent.append(element);
    await element.updateComplete;

    expect(window.fetch).to.have.been.calledOnce;
    expect(logo(element)).to.exist;
  });

  it('centers a short document name and slides a longer one before ellipsis', async () => {
    const element = await renderLayout({ logo: { src: logoPath } });
    await waitUntil(() => logo(element)?.naturalWidth);
    const header = appBar(element);
    const title = element.shadowRoot!.querySelector<HTMLElement>('#title')!;
    header.style.width = '1280px';

    element.docName = 'Station';
    await element.updateComplete;
    await nextFrame();
    const headerRect = header.getBoundingClientRect();
    const shortRect = title.getBoundingClientRect();
    expect((shortRect.left + shortRect.right) / 2).to.be.closeTo(
      (headerRect.left + headerRect.right) / 2,
      1
    );
    expectTitlePlacement(header, title);

    const probe = 'A_very_long_substation_document_name_'.repeat(5);
    element.docName = probe;
    await element.updateComplete;
    await nextFrame();
    const start = header
      .querySelector('.app-bar-start')!
      .getBoundingClientRect();
    const end = header.querySelector('.app-bar-end')!.getBoundingClientRect();
    const gap = end.left - start.right;
    const symmetric =
      headerRect.width - 2 * Math.max(start.width, end.width);
    expect(title.scrollWidth).to.be.greaterThan(gap);
    const count = Math.round(
      ((Math.max(symmetric, 0) + gap) / 2) / (title.scrollWidth / probe.length)
    );
    element.docName = probe.slice(0, Math.max(1, count));
    await element.updateComplete;
    await nextFrame();
    const placedHeader = header.getBoundingClientRect();
    const mediumRect = title.getBoundingClientRect();
    const centeredLeft =
      placedHeader.left + (placedHeader.width - mediumRect.width) / 2;
    const overlapsStart = centeredLeft < start.right - 1;
    const overlapsEnd = centeredLeft + mediumRect.width > end.left + 1;
    expect(overlapsStart || overlapsEnd).to.equal(true);
    expect(overlapsStart && overlapsEnd).to.equal(false);
    expectTitlePlacement(header, title);

    element.docName = probe;
    await element.updateComplete;
    await nextFrame();
    expectTitlePlacement(header, title);
  });

  it('keeps a long title inside the gap after resizing and reconnecting', async () => {
    const element = await renderLayout({ logo: { src: logoPath } });
    element.docName = 'A_very_long_substation_document_name_'.repeat(5);
    await waitUntil(() => logo(element)?.naturalWidth);
    const header = appBar(element);
    const title = element.shadowRoot!.querySelector<HTMLElement>('#title')!;
    const actions = () =>
      Array.from(
        header.querySelectorAll<HTMLElement>('.app-bar-end mwc-icon-button')
      );

    for (const width of [1280, 800, 600]) {
      header.style.width = `${width}px`;
      await waitUntil(() => {
        const titleRect = title.getBoundingClientRect();
        return (
          titleRect.width > 0 &&
          titleRect.left >= logo(element)!.getBoundingClientRect().right - 1 &&
          actions().every(
            action => titleRect.right <= action.getBoundingClientRect().left + 1
          )
        );
      });
      expectTitlePlacement(header, title);
      if (width === 800) {
        const parent = element.parentElement!;
        element.remove();
        parent.append(element);
        await element.updateComplete;
      }
    }
  });

  for (const username of [
    'Max Mustermann',
    'LongCustomerUsername'.repeat(10),
  ]) {
    it(`keeps the user label on one line and the actions visible (${username.length} characters)`, async () => {
      const element = await renderLayout({ logo: { src: logoPath } }, username);
      element.docName = 'A_very_long_substation_document_name_'.repeat(5);
      await waitUntil(() => logo(element)?.naturalWidth);
      logo(element)!.style.width = '240px';
      const header = appBar(element);
      const title = element.shadowRoot!.querySelector<HTMLElement>('#title')!;
      const user = header.querySelector<HTMLElement>('.app-bar-end > span')!;
      const buttons = Array.from(
        header.querySelectorAll<HTMLElement>('.app-bar-end mwc-icon-button')
      );

      for (const width of [1280, 800, 600, 400]) {
        header.style.width = `${width}px`;
        await nextFrame();
        await nextFrame();
        const headerRect = header.getBoundingClientRect();
        const titleRect = title.getBoundingClientRect();
        const userRect = user.getBoundingClientRect();
        expect(userRect.height).to.be.lessThan(32);
        if (width > 640) {
          expect(userRect.width).to.be.greaterThan(0);
          expect(userRect.top).to.be.at.least(headerRect.top);
          expect(userRect.bottom).to.be.at.most(headerRect.bottom);
        } else {
          expect(getComputedStyle(user).display).to.equal('none');
        }
        expect(getComputedStyle(user).textOverflow).to.equal('ellipsis');
        if (width >= 600) {
          expectTitlePlacement(header, title);
          expect(titleRect.left).to.be.at.least(
            logo(element)!.getBoundingClientRect().right - 1
          );
          const actionsLeft =
            userRect.width > 0
              ? userRect.left
              : buttons[0].getBoundingClientRect().left;
          expect(titleRect.right).to.be.at.most(actionsLeft);
        }
        buttons.forEach(button => {
          const buttonRect = button.getBoundingClientRect();
          expect(buttonRect.width).to.equal(48);
          expect(buttonRect.left).to.be.at.least(headerRect.left);
          expect(buttonRect.right).to.be.at.most(headerRect.right);
        });
      }
    });
  }

  it('keeps the user label and actions within the default header', async () => {
    const element = await renderLayout({}, 'LongCustomerUsername'.repeat(10));
    element.docName = 'A_very_long_substation_document_name_'.repeat(5);
    const header = appBar(element);
    const user = header.querySelector<HTMLElement>('.app-bar-end > span')!;

    for (const width of [1280, 600, 400]) {
      header.style.width = `${width}px`;
      await nextFrame();
      await nextFrame();
      const headerRect = header.getBoundingClientRect();
      const userRect = user.getBoundingClientRect();
      const titleRect = header.querySelector('#title')!.getBoundingClientRect();
      expect(userRect.height).to.be.lessThan(32);
      const actionsLeft =
        userRect.width > 0
          ? userRect.left
          : header
              .querySelector('.app-bar-end mwc-icon-button')!
              .getBoundingClientRect().left;
      expect(titleRect.right).to.be.at.most(actionsLeft);
      header
        .querySelectorAll('.app-bar-end mwc-icon-button')
        .forEach(button => {
          expect(button.getBoundingClientRect().right).to.be.at.most(
            headerRect.right
          );
        });
    }
  });
});
