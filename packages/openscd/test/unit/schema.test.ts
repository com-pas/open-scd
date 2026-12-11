import { expect } from '@open-wc/testing';

import {
  isSCLNamespace,
  newEmptySCD,
  SCL_NAMESPACE,
} from '../../src/schemas.js';

describe('schema', () => {
  it('when element belongs to SCL Namespace, function should return true', () => {
    const doc = document.implementation.createDocument(
      SCL_NAMESPACE,
      null,
      null
    );
    const element = doc.createElementNS(SCL_NAMESPACE, 'SCL');

    expect(isSCLNamespace(element)).to.be.true;
  });

  it('when element not belonging to SCL Namespace, function should return false', () => {
    const doc = document.implementation.createDocument(
      SCL_NAMESPACE,
      null,
      null
    );
    const element = doc.createElementNS(
      'https://someother.namespace.com',
      'SCL'
    );

    expect(isSCLNamespace(element)).to.be.false;
  });

  it('creates a 2007C5 document with a UUID on its Header', () => {
    const doc = newEmptySCD('project', '2007C5');

    expect(doc.documentElement.getAttribute('version')).to.equal('2007');
    expect(doc.documentElement.getAttribute('revision')).to.equal('C');
    expect(doc.documentElement.getAttribute('release')).to.equal('5');
    expect(doc.querySelector('Header')?.getAttribute('uuid')).to.match(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
    );
  });
});
