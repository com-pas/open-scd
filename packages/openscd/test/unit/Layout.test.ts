import { expect, fixture, html, waitUntil } from '@open-wc/testing';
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
