# Security Specification — SILEVA STORE

## 1. Data Invariants
1. Only verified admins (`carmeryi659@gmail.com` with `email_verified == true` or a UID present in `/admins/{uid}`) may create, modify, or delete `secciones`, `preguntas`, `configuracion`, `abc_productos`, or `admins`.
2. Public respondents (la propietaria) may ONLY read `estado == 'activa'` documents in `secciones` and `preguntas`, and read `/configuracion/formulario`.
3. Every `pregunta` references a valid `seccionId` whose parent document exists in `/secciones/{seccionId}` on creation.
4. `versiones` is append-only (immutable history). Neither updates nor deletes are allowed. Restoring a version creates a new version document.
5. `entrevistas` forbids unauthenticated `list` queries. Only admins can list or read completed interviews.
6. Non-admin respondents may create an `entrevista` with a random 16–128 char `accessToken`, and may update ONLY their own `en_progreso` interview by supplying the exact matching `accessToken`. Once `estado == 'completada'`, only an admin can update or delete it.
7. All `createdAt` and `updatedAt` fields must match `request.time` on creation, and `updatedAt == request.time` with immutable `createdAt` on update.
8. Every string has an explicit `.size()` bound and every list has an explicit `.size()` bound matching `firebase-blueprint.json`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated create on `preguntas`**: `{ id: "p1", texto: "Hack", ... }` -> Denied (not admin).
2. **Spoofed admin email (`email_verified: false`)**: token email matches `carmeryi659@gmail.com` with `email_verified: false` -> Denied.
3. **Shadow field on `secciones`**: valid `Seccion` plus `{ isSuperAdmin: true }` -> Denied by `hasOnly`.
4. **Orphan `pregunta`**: valid `Pregunta` referencing non-existent `seccionId: "ghost_sec"` -> Denied by `exists()`.
5. **Client timestamp forgery on `versiones`**: `createdAt` set to `"2020-01-01"` -> Denied by `== request.time`.
6. **Mutating immutable `versiones`**: `updateDoc(doc(db, 'versiones', 'v1'), { descripcionCambios: 'tampered' })` -> Denied (`allow update: if false`).
7. **Unauthenticated `list` on `entrevistas`**: `getDocs(collection(db, 'entrevistas'))` -> Denied (`isAdmin()`).
8. **Updating a completed `entrevista` without admin**: `updateDoc` changing `respuestas` when `existing().estado == 'completada'` -> Denied (terminal state lock).
9. **Wrong `accessToken` on `en_progreso` interview update**: `incoming().accessToken != existing().accessToken` -> Denied.
10. **Self-assigned admin**: signed-in non-admin creating `/admins/{ownUid}` -> Denied (`isAdmin()`).
11. **Oversized ID poisoning**: `preguntaId` of length 200 or containing spaces/slashes -> Denied by `isValidId()`.
12. **Negative sales / price poisoning in `abc_productos`**: `{ cantidadVendida: -50, precioUnitario: -10 }` -> Denied by numeric bounds check.
