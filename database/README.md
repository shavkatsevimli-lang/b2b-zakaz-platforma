# PostgreSQL Database

Bu papka production database uchun tayyor schema va demo seedlarni saqlaydi.

## Fayllar

- `schema.sql` - asosiy jadvallar, enumlar, foreign key va indexlar
- `seed.sql` - demo ma'lumotlar

## Tavsiya etilgan ish tartibi

1. PostgreSQL yarating
2. `schema.sql` ni ishlating
3. `seed.sql` ni ishlating
4. JSON backendni asta-sekin repository/service qatlam orqali SQL ga ulang

## Keyingi qadam

- password hash (`argon2` yoki `bcrypt`)
- migrations tool (`drizzle`, `knex`, `prisma`, `typeorm`, `sequelize`, `laravel migrations`)
- audit log write
- push queue
- order analytics materialized view
