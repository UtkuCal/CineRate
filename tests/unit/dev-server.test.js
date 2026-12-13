// Geliştirme sunucusu (npm start) güvenliği: istek yolu proje klasörünün dışına çıkamaz.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { resolveSafePath } from '../serve.js';

describe('resolveSafePath: proje klasörü dışına çıkılamaz', () => {
    const root = '/home/u/cinerate';
    test('proje içindeki dosyalar', () => {
        assert.equal(resolveSafePath(root, '/js/main.js'), '/home/u/cinerate/js/main.js');
        assert.match(resolveSafePath(root, '/'), /^\/home\/u\/cinerate\/?$/);
    });
    test('kardeş klasör (aynı önekle başlayan) ve üst klasörler reddedilir', () => {
        assert.equal(resolveSafePath(root, '/../cinerate-gizli/secret.txt'), null);
        assert.equal(resolveSafePath(root, '/../../etc/passwd'), null);
    });
});
