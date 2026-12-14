import {
  customElement,
  html,
  LitElement,
  property,
  PropertyValues,
  state,
  TemplateResult,
  query,
  css,
} from 'lit-element';
import { nothing } from 'lit-html';
import { get } from 'lit-translate';
import { classMap } from 'lit-html/directives/class-map.js';
import { newPendingStateEvent } from '@compas-oscd/core';
import { newSettingsUIEvent } from '@compas-oscd/core';
import { OscdApi } from '@compas-oscd/core';
import { XMLEditor } from '@openscd/oscd-editor';
import {
  MenuItem,
  Validator,
  MenuPlugin,
  pluginIcons,
  OpenSCD
} from '../open-scd.js';

import {
  Plugin,
  ContentContext,
  PluginKind
} from "../plugin.js"

import {
  HistoryUIKind,
  newEmptyIssuesEvent,
  newHistoryUIEvent
} from './History.js';
import type { Drawer } from '@material/mwc-drawer';
import type { ActionDetail } from '@material/mwc-list';
import { List } from '@material/mwc-list';
import type { ListItem } from '@material/mwc-list/mwc-list-item';

import '@material/mwc-drawer';
import '@material/mwc-list';
import '@material/mwc-dialog';
import '@material/mwc-switch';
import '@material/mwc-select';
import '@material/mwc-textfield';
import { pluginTag } from '../plugin-tag.js';

import {OscdPluginManager} from "./plugin-manager/plugin-manager.js";
import "./plugin-manager/plugin-manager.js";
import {OscdCustomPluginDialog} from "./plugin-manager/custom-plugin-dialog.js";
import "./plugin-manager/custom-plugin-dialog.js";
import "./menu-tabs/menu-tabs.js";
import { TabActivatedEvent } from "./menu-tabs/menu-tabs.js";
import {
  CustomerBranding,
  CustomerLogo,
  loadCustomerBranding,
} from './customer-branding.js';

/**
 * This is a template literal tag function. See:
 * https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Template_literals#tagged_templates
 *
 * Passes its arguments to LitElement's `html` tag after combining the first and
 * last expressions with the first two and last two static strings.
 * Throws unless the first and last expressions are identical strings.
 *
 * We need this to get around the expression location limitations documented in
 * https://lit.dev/docs/templates/expressions/#expression-locations
 *
 * After upgrading to Lit 2 we can use their static HTML functions instead:
 * https://lit.dev/docs/api/static-html/
 */
function staticTagHtml(
  oldStrings: ReadonlyArray<string>,
  ...oldArgs: unknown[]
): TemplateResult {
  const args = [...oldArgs];
  const firstArg = args.shift();
  const lastArg = args.pop();

  if (firstArg !== lastArg)
    throw new Error(
      `Opening tag <${firstArg}> does not match closing tag </${lastArg}>.`
    );

  const strings = [...oldStrings] as string[] & { raw: string[] };
  const firstString = strings.shift();
  const secondString = strings.shift();

  const lastString = strings.pop();
  const penultimateString = strings.pop();

  strings.unshift(`${firstString}${firstArg}${secondString}`);
  strings.push(`${penultimateString}${lastArg}${lastString}`);

  return html(<TemplateStringsArray>strings, ...args);
}

interface RenderAblePlugin {
  src?: string;
  kind: string;
  content?: ContentContext;
}

@customElement('oscd-layout')
export class OscdLayout extends LitElement {

  /** The `XMLDocument` to be edited */
  @property({ attribute: false }) doc: XMLDocument | null = null;
  /** The name of the current [[`doc`]] */
  @property({ type: String }) docName = '';
  /** Index of the last [[`EditorAction`]] applied. */
  @property({ type: Number }) editCount = -1;

  /** XML Editor to apply changes to the scd */
  @property({ type: Object }) editor!: XMLEditor;

  /** The plugins to render the layout. */
  @property({ type: Array }) plugins: Plugin[] = [];

  /** The open-scd host element */
  @property({ type: Object }) host!: OpenSCD;

  @state() validated: Promise<void> = Promise.resolve();
  @state() shouldValidate = false;
  @state() activeEditor: Plugin | undefined = this.calcActiveEditors()[0];
  @state() protected branding: CustomerBranding = {};
  private brandingRequested = false;

  @query('#menu') menuUI!: Drawer;
  @query('#menuContent') menuContent!: List;
  @query('#pluginManager') pluginUI!: OscdPluginManager;
  @query('#pluginList') pluginList!: List;
  @query('#pluginAdd') pluginDownloadUI!: OscdCustomPluginDialog;

  protected update(changedProperties: PropertyValues): void {
    if (
      changedProperties.has('plugins') ||
      changedProperties.has('doc') ||
      changedProperties.has('activeEditor')
    ) {
      const availableEditors = this.calcActiveEditors();
      this.activeEditor =
        availableEditors.find(
          editor =>
            editor.name === this.activeEditor?.name &&
            editor.src === this.activeEditor?.src
        ) ?? availableEditors[0];
    }

    super.update(changedProperties);
  }

  render(): TemplateResult {
    return html`
      <div
        @open-plugin-download=${() => this.pluginDownloadUI.show()}
        @oscd-activate-editor=${this.handleActivateEditorByEvent}
        @oscd-run-menu=${this.handleRunMenuByEvent}
      >
        <slot></slot>
        ${this.renderHeader()} ${this.renderAside()} ${this.renderMenuContent()}
        ${this.renderContent()} ${this.renderLanding()} ${this.renderPlugging()}
      </div>
    `;
  }

  protected componentHtml(strings: TemplateStringsArray, ...values: unknown[]): TemplateResult {
    return html(strings, ...values);
  }


  private renderPlugging(): TemplateResult {
    return html` ${this.renderPluginUI()} ${this.renderDownloadUI()} `;
  }

  private getMenuContent(src: string) {
    const tag = pluginTag(src);
    return this.menuContent.querySelector(tag);
  }

  /** Renders the "Add Custom Plug-in" UI*/
  protected renderDownloadUI(): TemplateResult {
    return html`
      <oscd-custom-plugin-dialog id="pluginAdd"></oscd-custom-plugin-dialog>
    `
  }

  /**
   * Renders the plug-in management UI (turning plug-ins on/off)
   */
  protected renderPluginUI(): TemplateResult {
    return html`
      <oscd-plugin-manager id="pluginManager" .plugins=${this.plugins}></oscd-plugin-manager>
    `
  }

  // Computed properties

  get validators(): Plugin[] {
    return this.plugins.filter(
      plugin => plugin.active && plugin.kind === 'validator'
    );
  }
  get menuEntries(): Plugin[] {
    return this.plugins.filter(
      plugin => plugin.active && plugin.kind === 'menu'
    );
  }
  get topMenu(): Plugin[] {
    return this.menuEntries.filter(plugin => plugin.position === 'top');
  }
  get middleMenu(): Plugin[] {
    return this.menuEntries.filter(plugin => plugin.position === 'middle');
  }
  get bottomMenu(): Plugin[] {
    return this.menuEntries.filter(plugin => plugin.position === 'bottom');
  }


  get menu(): (MenuItem | 'divider')[] {

    const topMenu = this.generateMenu(this.topMenu, 'top');
    const middleMenu = this.generateMenu(this.middleMenu, 'middle');
    const bottomMenu = this.generateMenu(this.bottomMenu, 'bottom');
    const validators = this.generateValidatorMenus(this.validators);
    const canUndo = this.editor.past.length > 0;
    const canRedo = this.editor.future.length > 0;

    if (middleMenu.length > 0) middleMenu.push('divider');
    if (bottomMenu.length > 0) bottomMenu.push('divider');

    return [
      'divider',
      ...topMenu,
      'divider',
      {
        icon: 'undo',
        name: 'undo',
        actionItem: true,
        action: (): void => {
          this.editor.undo();
        },
        disabled: (): boolean => !canUndo,
        kind: 'static',
        content: { tag: '' },
      },
      {
        icon: 'redo',
        name: 'redo',
        actionItem: true,
        action: (): void => {
          this.editor.redo();
        },
        disabled: (): boolean => !canRedo,
        kind: 'static',
        content: { tag: '' },
      },
      ...validators,
      {
        icon: 'list',
        name: 'menu.viewLog',
        actionItem: true,
        action: (): void => {
          this.dispatchEvent(newHistoryUIEvent(true, HistoryUIKind.log));
        },
        kind: 'static',
        content: { tag: '' },
      },
      {
        icon: 'history',
        name: 'menu.viewHistory',
        actionItem: true,
        action: (): void => {
          this.dispatchEvent(newHistoryUIEvent(true, HistoryUIKind.history));
        },
        kind: 'static',
        content: { tag: '' },
      },
      {
        icon: 'rule',
        name: 'menu.viewDiag',
        actionItem: true,
        action: (): void => {
          this.dispatchEvent(newHistoryUIEvent(true, HistoryUIKind.diagnostic));
        },
        kind: 'static',
        content: { tag: '' },
      },
      'divider',
      ...middleMenu,
      {
        icon: 'settings',
        name: 'settings.title',
        action: (): void => {
          this.dispatchEvent(newSettingsUIEvent(true));
        },
        kind: 'static',
        content: { tag: '' },
      },
      ...bottomMenu,
      {
        icon: 'extension',
        name: 'plugins.heading',
        action: (): void => this.pluginUI.show(),
        kind: 'static',
        content: { tag: '' },
      },
    ];
  }

  get editors(): Plugin[] {
    return this.plugins.filter(
      plugin => plugin.active && plugin.kind === 'editor'
    );
  }

  // Keyboard Shortcuts
  private handleKeyPress(e: KeyboardEvent): void {
    // currently we only handley key shortcuts when users press ctrl
    if(!e.ctrlKey){ return }

    const keyFunctionMap: {[key:string]: () => void} = {
      'm': () => this.menuUI.open = !this.menuUI.open,
      'o': () => this.menuUI.querySelector<ListItem>('mwc-list-item[iconid="folder_open"]')?.click(),
      'O': () => this.menuUI.querySelector<ListItem>('mwc-list-item[iconid="create_new_folder"]')?.click(),
      's': () => this.menuUI.querySelector<ListItem>('mwc-list-item[iconid="save"]')?.click(),
      'P': () => this.pluginUI.show(),
    }

    const fn = keyFunctionMap[e.key];
    if(!fn){ return; }

    e.preventDefault();
    fn();
  }

  connectedCallback(): void {
    super.connectedCallback();
    if (!this.brandingRequested) {
      this.brandingRequested = true;
      loadCustomerBranding().then(branding => (this.branding = branding));
    }
    this.host.addEventListener('close-drawer', async () => {
      this.menuUI.open = false;
    });
    this.host.addEventListener('validate', async () => {
      this.shouldValidate = true;
      await this.validated;

      if (!this.shouldValidate){ return; }

      this.shouldValidate = false;

      this.validated = Promise.allSettled(
        this.menuUI
          .querySelector('mwc-list')!
          .items.filter(item => item.className === 'validator')
          .map(item => {
            const src = item.dataset.src ?? '';
            const menuContentElement = this.getMenuContent(src);

            if (!menuContentElement) {
              return;
            }

            this.dispatchEvent(newEmptyIssuesEvent(src));

            return (menuContentElement as unknown as Validator).validate()
          })
      ).then();
      this.dispatchEvent(newPendingStateEvent(this.validated));
    });
    this.handleKeyPress = this.handleKeyPress.bind(this);
    document.onkeydown = this.handleKeyPress;

    document.addEventListener("open-plugin-download", () => {
      this.pluginDownloadUI.show();
    });
  }

  private generateMenu(plugins:Plugin[], kind: 'top' | 'middle' | 'bottom'): (MenuItem | 'divider')[]{
    return plugins.map(plugin => {
      return {
        icon: plugin.icon || pluginIcons['menu'],
        name: plugin.name,
        src: plugin.src,
        action: ae => {
          const menuContentElement = this.getMenuContent(plugin.src);
          if (!menuContentElement) {
            return;
          }

          this.dispatchEvent(newPendingStateEvent((menuContentElement as unknown as MenuPlugin).run()))
        },
        disabled: (): boolean => plugin.requireDoc! && this.doc === null,
        content: plugin.content ?? { tag: '' },
        kind: kind,
      }
    })
  }

  private generateValidatorMenus(plugins: Plugin[]): (MenuItem | 'divider')[] {
    return plugins.map(plugin =>{
      return {
        icon: plugin.icon || pluginIcons['validator'],
        name: plugin.name,
        src: plugin.src,
        action: ae => {
          this.dispatchEvent(newEmptyIssuesEvent(plugin.src));

          const menuContentElement = this.getMenuContent(plugin.src);
          if (!menuContentElement) {
            return;
          }

          this.dispatchEvent(newPendingStateEvent((menuContentElement as unknown as Validator).validate()))
        },
        disabled: (): boolean => this.doc === null,
        content: plugin.content ?? { tag: '' },
        kind: 'validator',
      }
    });
  }

  private renderMenuItem(me: MenuItem | 'divider'): TemplateResult {
    const isDivider = me === 'divider';
    const hasActionItem = me !== 'divider' && me.actionItem;

    if (isDivider) { return html`<li divider padded role="separator"></li>`; }
    if (hasActionItem){ return html``; }
    return html`
      <mwc-list-item
        class="${me.kind}"
        iconid="${me.icon}"
        graphic="icon"
        data-name="${me.name}"
        data-src="${me.src ?? ''}"
        .disabled=${me.disabled?.() || !me.action}
        ><mwc-icon slot="graphic">${me.icon}</mwc-icon>
        <span>${get(me.name)}</span>
        ${me.hint
          ? html`<span slot="secondary"><tt>${me.hint}</tt></span>`
          : ''}
      </mwc-list-item>
    `;
  }

  protected renderActionItem(me: MenuItem | 'divider'): TemplateResult {
    if(me === 'divider' || !me.actionItem){ return html`` }

    return html`
    <mwc-icon-button
      icon="${me.icon}"
      label="${me.name}"
      ?disabled=${me.disabled?.() || !me.action}
      @click=${me.action}
    ></mwc-icon-button>`;
  }

  private renderEditorTab({ name, icon }: Plugin): TemplateResult {
    return html`<mwc-tab label=${name} icon=${icon || 'edit'}> </mwc-tab>`;
  }

  /** Renders top bar which features icon buttons for undo, redo, log, scl history and diagnostics*/
  protected renderHeader(): TemplateResult {
    const { logo } = this.branding;
    // Both size anchors must precede the title in DOM order.
    return html`<header class=${logo ? 'app-bar has-logo' : 'app-bar'}>
      <div class="app-bar-start">
        <mwc-icon-button
          icon="menu"
          label="Menu"
          @click=${() => (this.menuUI.open = true)}
        ></mwc-icon-button>
        ${logo ? this.renderLogo(logo) : nothing}
      </div>
      <div class="app-bar-end" role="toolbar">${this.renderActionItems()}</div>
      ${this.renderTitle()}
    </header>`;
  }

  protected renderLogo({ src, alt }: CustomerLogo): TemplateResult {
    return html`<img
      id="logo"
      src=${src}
      alt=${alt}
      @error=${() => {
        console.warn('Ignoring customer branding: logo image failed to load.');
        this.branding = {};
      }}
    />`;
  }

  /** Renders the document name. The element keeps id="title". */
  protected renderTitle(): TemplateResult {
    return html`<div class="app-bar-title" id="title">${this.docName}</div>`;
  }

  /** Renders the action buttons on the right side of the top bar. */
  protected renderActionItems(): TemplateResult {
    return  html`${this.menu.map(this.renderActionItem)}`;
  }

  protected renderMenuContent(): TemplateResult {
    return html`
      <div id="menuContent">
        ${
          this.menu
            .filter(p => (p as MenuItem).content)
            .map(p => this.renderPluginContent((p as MenuItem)))
        }
      </div>
    `;
  }

  /**
   * Renders a drawer toolbar featuring the scl filename, enabled menu plugins,
   * settings, help, scl history and plug-ins management
   */
  protected renderAside(): TemplateResult {
    const makeListAction = (menuItems : (MenuItem|'divider')[]) => {
      return (ae: CustomEvent<ActionDetail>) => {
        //FIXME: dirty hack to be fixed in open-scd-core
        //       if clause not necessary when oscd... components in open-scd not list
        if (!(ae.target instanceof List)) return;
        this.menuUI.open = false;
        (<MenuItem>(
          menuItems.filter(
            item => item !== 'divider' && !item.actionItem
          )[ae.detail.index]
        ))?.action?.(ae);
      }
    }

    return html`
      <mwc-drawer class="mdc-theme--surface" hasheader type="modal" id="menu">
        <span slot="title">${get('menu.title')}</span>
          ${renderTitle(this.docName)}
        <mwc-list
          wrapFocus
          @action=${makeListAction(this.menu)}
        >
          ${this.menu.map(this.renderMenuItem)}
        </mwc-list>
      </mwc-drawer>
    `;

    function renderTitle(docName?: string){
      if(!docName) return html``;

      return html`<span slot="subtitle">${docName}</span>`;
    }


  }

  private calcActiveEditors(){
    const hasActiveDoc = Boolean(this.doc);

    return this.editors
      .filter(editor => {
        // this is necessary because `requireDoc` can be undefined
        // and that is not the same as false
        const doesNotRequireDoc = editor.requireDoc === false
        return doesNotRequireDoc || hasActiveDoc
      })
  }

  /** Renders the enabled editor plugins and a tab bar to switch between them*/
  protected renderContent(): TemplateResult {

    const activeEditors = this.calcActiveEditors()
      .map(this.renderEditorTab)

    const hasActiveEditors = activeEditors.length > 0;
    if(!hasActiveEditors){ return html``; }

    const renderEditorContent = (doc: XMLDocument | null, activeEditor?: Plugin) => {
      const editor = activeEditor;
      const requireDoc = editor?.requireDoc
      if(requireDoc && !doc) { return html`` }

      const tag = editor?.content?.tag;
      if(!tag) { return html`` }

      return this.renderPluginContent(editor);
    }

    return html`
      <oscd-menu-tabs
        .editors=${this.calcActiveEditors()}
        .activeEditor=${this.activeEditor}
        @oscd-editor-tab-activated=${this.handleEditorTabActivated}
      >
      </oscd-menu-tabs>
      ${renderEditorContent(this.doc, this.activeEditor, )}
    `;
  }

  private handleEditorTabActivated(e: TabActivatedEvent){
    this.activeEditor = e.detail.editor
  }

  private handleActivateEditorByEvent(e: CustomEvent<{name: string, src: string}>): void {
    const {name, src} = e.detail;
    const editors = this.calcActiveEditors()
    const wantedEditor = editors.find(editor => editor.name === name || editor.src === src)
    if(!wantedEditor){ return; } // TODO: log error

    this.activeEditor = wantedEditor;
  }

  private handleRunMenuByEvent(e: CustomEvent<{name: string}>): void {

    // TODO: this is a workaround, fix it
    this.menuUI.open = true;
    const menuEntry = this.menuUI.querySelector(`[data-name="${e.detail.name}"]`) as HTMLElement

    const menuContentElement = this.getMenuContent(menuEntry.dataset.src ?? '');
    if (!menuContentElement) {
      return;
    }

    (menuContentElement as unknown as MenuPlugin).run();
  }

  /**
   * Renders the landing buttons (open project and new project)
   * it no document loaded we display the menu item that are in the position
   * 'top' and are not disabled
   *
   * To enable replacement of this part we have to convert it to either an addon
   * or a plugin
   */
  protected renderLanding(): TemplateResult {
    if(this.doc){ return html``; }

    return html`
      <div class="landing">
        ${renderMenuItems(this.menu, this.menuUI)}
      </div>`

      function renderMenuItems(menuItemsAndDividers: (MenuItem | 'divider')[], menuUI: Drawer){

        const menuItems = menuItemsAndDividers.filter(mi => mi !== 'divider') as MenuItem[];

        return menuItems.map((mi: MenuItem, index) => {
            if(mi.kind !== 'top' || mi.disabled?.()) { return html``; }

            return html`
              <mwc-icon-button
                class="landing_icon"
                icon="${mi.icon}"
                @click="${() => clickListItem(index)}"
              >
                <div class="landing_label">${mi.name}</div>
              </mwc-icon-button>
            `
          })

          function clickListItem(index:number) {
            const listItem = menuUI.querySelector('mwc-list')!.items[index];
            listItem.click();
          }

      }
    }

    protected renderPluginContent(plugin: RenderAblePlugin): TemplateResult {
      const tag = plugin.content?.tag ?? '';

      if (!tag) {
        return html``;
      }

      const osdcApi = new OscdApi(tag);
      return staticTagHtml`<${tag}
          .doc=${this.doc}
          .docName=${this.docName}
          .editCount=${this.editCount}
          .docVersion=${this.editCount}
          .plugins=${this.host.storedPlugins}
          .docId=${this.host.docId}
          .pluginId=${plugin.src}
          .nsdoc=${this.host.nsdoc}
          .docs=${this.host.docs}
          .locale=${this.host.locale}
          .oscdApi=${osdcApi}
          .editor=${this.editor}
          class="${classMap({
            plugin: true,
            menu: plugin.kind === 'menu',
            validator: plugin.kind === 'validator',
            editor: plugin.kind === 'editor',
          })}"
        ></${tag}>`
    }




  static styles = css`

    :host > div {
      height: calc(-4px + 100vh);   /* 4px is the bottom progressbar from the oscd-waiter wrapper */
      display: flex;
      flex-direction: column;
      min-height: 0;
    }
  
    .plugin.editor {
      min-height: 0;
      flex: 1;
      height: 100%;
      overflow: auto;
      /* Containing block. A static host lets a tall shadow tree (e.g. communication-plugin) grow the document scroll height. */
      position: relative;
    }

    mwc-drawer {
      position: absolute;
      top: 0;
    }

    /* mwc-drawer hardcodes title/subtitle to rgba(0,0,0,…). Color the slotted
     * nodes here so they follow the Solarized scale in light and dark. */
    mwc-drawer [slot='title'] {
      color: var(--oscd-base02);
    }

    mwc-drawer [slot='subtitle'] {
      color: var(--oscd-base01);
    }

    .app-bar {
      position: relative;
      container-type: inline-size;
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      align-items: center;
      flex: 0 0 auto;
      box-sizing: border-box;
      height: 64px;
      background: var(--oscd-internal-nav-primary);
      color: var(--oscd-internal-nav-primary-text);
      /* Do not use --oscd-primary here (that token is plugin-facing and may be adaptive). */
      --mdc-theme-primary: var(--oscd-internal-nav-primary);
      --mdc-theme-on-primary: var(--oscd-internal-nav-primary-text);
      --mdc-theme-text-disabled-on-light: color-mix(
        in srgb,
        var(--oscd-internal-nav-primary-text) 38%,
        transparent
      );
    }

    .app-bar-start,
    .app-bar-end {
      box-sizing: border-box;
      grid-row: 1;
      min-width: 0;
      display: flex;
      align-items: center;
      padding: 8px 12px;
    }

    .has-logo .app-bar-start,
    .app-bar-end {
      max-width: calc(50cqw - 2rem);
    }

    .app-bar-start {
      anchor-name: --app-bar-start;
      grid-column: 1;
    }

    /* Zero-width anchor on the header center. The title centers on it, then
       shifts until it meets the logo or the actions. */
    .has-logo::before {
      content: '';
      position: absolute;
      grid-column: 1 / -1;
      grid-row: 1;
      left: 50%;
      width: 0;
      height: 0;
      pointer-events: none;
      anchor-name: --app-bar-center;
    }

    .app-bar-end {
      anchor-name: --app-bar-end;
      grid-column: 3;
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: max-content;
      min-width: min-content;
    }

    .app-bar-end:has(> span) {
      grid-template-columns: minmax(0, max-content);
    }

    .app-bar-start > mwc-icon-button {
      flex-shrink: 0;
    }

    .app-bar-end > span {
      min-width: 0;
      max-width: 12rem;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    @container (max-width: 40rem) {
      .app-bar-end > span {
        display: none;
      }

      .app-bar-end:has(> span) {
        grid-template-columns: none;
      }
    }

    .app-bar-title {
      grid-column: 2;
      grid-row: 1;
      min-width: 0;
      padding: 8px 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      -moz-osx-font-smoothing: grayscale;
      -webkit-font-smoothing: antialiased;
      font-family: var(
        --mdc-typography-headline6-font-family,
        var(--mdc-typography-font-family, Roboto, sans-serif)
      );
      font-size: var(--mdc-typography-headline6-font-size, 1.25rem);
      line-height: var(--mdc-typography-headline6-line-height, 2rem);
      font-weight: var(--mdc-typography-headline6-font-weight, 500);
      letter-spacing: var(--mdc-typography-headline6-letter-spacing, 0.0125em);
      text-decoration: var(--mdc-typography-headline6-text-decoration, inherit);
      text-transform: var(--mdc-typography-headline6-text-transform, inherit);
    }

    .has-logo .app-bar-title {
      position: absolute;
      position-anchor: --app-bar-center;
      grid-column: 1 / -1;
      left: anchor(--app-bar-start right);
      right: anchor(--app-bar-end left);
      width: max-content;
      max-width: 0;
      max-width: calc(
        100% - anchor-size(--app-bar-start width) -
          anchor-size(--app-bar-end width)
      );
      margin: 0;
      justify-self: anchor-center;
      text-align: start;
    }

    #logo {
      display: block;
      min-width: 0;
      height: var(--oscd-compas-theme-logo-height, 30px);
      max-width: 240px;
      object-fit: contain;
      margin-inline: 8px;
    }

    mwc-tab {
      background-color: var(--oscd-internal-nav-primary);
      --mdc-theme-primary: var(--oscd-internal-nav-primary-text-active);
    }

    mwc-tab.active {
      background-color: var(--oscd-internal-nav-primary-active);
    }

    input[type='file'] {
      display: none;
    }

    mwc-dialog {
      --mdc-dialog-max-width: 98vw;
    }

    mwc-dialog > form {
      display: flex;
      flex-direction: column;
    }

    mwc-dialog > form > * {
      display: block;
      margin-top: 16px;
    }

    mwc-linear-progress {
      position: fixed;
      --mdc-linear-progress-buffer-color: var(--primary);
      --mdc-theme-primary: var(--secondary);
      left: 0px;
      top: 0px;
      width: 100%;
      pointer-events: none;
      z-index: 1000;
    }

    tt {
      font-family: 'Roboto Mono', monospace;
      font-weight: 300;
    }

    #menuContent {
      height: 0px;
    }

    .landing {
      position: absolute;
      text-align: center;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: 100%;
    }

    .landing_icon:hover {
      box-shadow: 0 12px 17px 2px rgba(0, 0, 0, 0.14),
        0 5px 22px 4px rgba(0, 0, 0, 0.12), 0 7px 8px -4px rgba(0, 0, 0, 0.2);
    }

    .landing_icon {
      margin: 12px;
      border-radius: 16px;
      width: 160px;
      height: 140px;
      text-align: center;
      color: var(--oscd-base2);
      background: var(--oscd-secondary);
      --mdc-icon-button-size: 100px;
      --mdc-icon-size: 100px;
      --mdc-ripple-color: rgba(0, 0, 0, 0);
      box-shadow: rgb(0 0 0 / 14%) 0px 6px 10px 0px,
        rgb(0 0 0 / 12%) 0px 1px 18px 0px, rgb(0 0 0 / 20%) 0px 3px 5px -1px;
      transition: box-shadow 280ms cubic-bezier(0.4, 0, 0.2, 1);
    }

    .landing_label {
      width: 160px;
      height: 50px;
      margin-top: 100px;
      margin-left: -30px;
      font-family: 'Roboto', sans-serif;
    }

    .plugin.menu {
      display: flex;
    }

    .plugin.validator {
      display: flex;
    }
  `;
}
