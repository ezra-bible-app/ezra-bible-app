/* This file is part of Ezra Bible App.

   Copyright (C) 2019 - 2026 Ezra Bible App Development Team <contact@ezrabibleapp.net>

   Ezra Bible App is free software: you can redistribute it and/or modify
   it under the terms of the GNU General Public License as published by
   the Free Software Foundation, either version 2 of the License, or
   (at your option) any later version.

   Ezra Bible App is distributed in the hope that it will be useful,
   but WITHOUT ANY WARRANTY; without even the implied warranty of
   MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
   GNU General Public License for more details.

   You should have received a copy of the GNU General Public License
   along with Ezra Bible App. See the file LICENSE.
   If not, see <http://www.gnu.org/licenses/>. */

// Jest's node environment does not expose the global fetch classes, so use node-fetch's
// (the same implementation isomorphic-fetch uses in production).
const { Response, Headers } = require('node-fetch');

function createFakeWebDavServer({ username, password, davRootPath }) {
  const files = new Map();
  const dirs = new Set([stripSlash(davRootPath)]);
  const requests = [];
  let etagCounter = 0;
  const failures = [];
  let networkDown = false;

  function stripSlash(p) {
    return p.length > 1 && p.endsWith('/') ? p.slice(0, -1) : p;
  }

  function nextEtag() {
    etagCounter += 1;
    return `"etag-${etagCounter}"`;
  }

  function isAuthorized(headers) {
    const expected = 'Basic ' + Buffer.from(`${username}:${password}`).toString('base64');
    return headers.get('authorization') === expected;
  }

  function encodeHref(pathname, isDir) {
    // Like Nextcloud: percent-encoded path segments, collections with a trailing slash
    const encoded = pathname.split('/').map(encodeURIComponent).join('/');
    return isDir ? encoded + '/' : encoded;
  }

  function responseXml(pathname, entry, isDir) {
    const props = isDir
      ? '<d:resourcetype><d:collection/></d:resourcetype>'
      : `<d:resourcetype/>
         <d:getcontentlength>${entry.content.length}</d:getcontentlength>
         <d:getlastmodified>${entry.modified.toUTCString()}</d:getlastmodified>
         <d:getetag>${entry.etag}</d:getetag>`;

    return `
  <d:response>
    <d:href>${encodeHref(pathname, isDir)}</d:href>
    <d:propstat>
      <d:prop>${props}</d:prop>
      <d:status>HTTP/1.1 200 OK</d:status>
    </d:propstat>
  </d:response>`;
  }

  function multistatusXml(responses) {
    return `<?xml version="1.0"?>
<d:multistatus xmlns:d="DAV:" xmlns:s="http://sabredav.org/ns" xmlns:oc="http://owncloud.org/ns">${responses.join('')}
</d:multistatus>`;
  }

  function parentOf(key) {
    return key.substring(0, key.lastIndexOf('/'));
  }

  function addDirWithAncestors(dirKey) {
    const root = stripSlash(davRootPath);
    let current = dirKey;

    while (current.length > root.length && current.startsWith(root)) {
      dirs.add(current);
      current = parentOf(current);
    }
  }

  async function fetch(url, init = {}) {
    const method = (init.method || 'GET').toUpperCase();
    const headers = new Headers(init.headers || {});
    const pathname = decodeURIComponent(new URL(url).pathname);
    const key = stripSlash(pathname);

    let body = init.body;
    if (body !== undefined && body !== null && !Buffer.isBuffer(body)) {
      body = Buffer.from(body instanceof ArrayBuffer ? new Uint8Array(body) : body);
    }

    requests.push({ method, url, pathname, headers, body });

    if (networkDown) {
      const err = new Error('getaddrinfo ENOTFOUND');
      err.code = 'ENOTFOUND';
      throw err;
    }

    const failIdx = failures.findIndex(f => f.method === method || f.method === '*');
    if (failIdx !== -1) {
      const { status } = failures.splice(failIdx, 1)[0];
      return new Response('', { status });
    }

    if (!isAuthorized(headers)) {
      return new Response('', { status: 401 });
    }

    switch (method) {
      case 'PROPFIND': {
        if (dirs.has(key)) {
          const responses = [responseXml(key, null, true)];

          if (headers.get('depth') === '1') {
            [...dirs].filter(d => d !== key && parentOf(d) === key)
              .forEach(d => responses.push(responseXml(d, null, true)));
            [...files.keys()].filter(f => parentOf(f) === key)
              .forEach(f => responses.push(responseXml(f, files.get(f), false)));
          }

          return new Response(multistatusXml(responses), { status: 207 });
        }
        const entry = files.get(key);
        if (!entry) return new Response('', { status: 404 });
        return new Response(multistatusXml([responseXml(key, entry, false)]), { status: 207 });
      }
      case 'GET': {
        const entry = files.get(key);
        if (!entry) return new Response('', { status: 404 });
        return new Response(entry.content, { status: 200, headers: { ETag: entry.etag } });
      }
      case 'PUT': {
        const parent = key.substring(0, key.lastIndexOf('/'));
        if (!dirs.has(parent)) return new Response('', { status: 409 });
        const etag = nextEtag();
        const existed = files.has(key);
        files.set(key, { content: Buffer.from(body || []), modified: new Date(), etag });
        return new Response('', { status: existed ? 204 : 201, headers: { ETag: etag } });
      }
      case 'MKCOL': {
        if (dirs.has(key)) return new Response('', { status: 405 });
        dirs.add(key);
        return new Response('', { status: 201 });
      }
      default:
        return new Response('', { status: 405 });
    }
  }

  return {
    fetch: jest.fn(fetch),
    files,
    dirs,
    requests,
    setFile(pathname, content, modified = new Date()) {
      const key = stripSlash(pathname);
      addDirWithAncestors(parentOf(key));
      files.set(key, { content: Buffer.from(content), modified, etag: nextEtag() });
    },
    mkdir(pathname) {
      addDirWithAncestors(stripSlash(pathname));
    },
    failNext(method, status) {
      failures.push({ method, status });
    },
    setNetworkDown(down) {
      networkDown = down;
    },
  };
}

module.exports = { createFakeWebDavServer };
