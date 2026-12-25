-- Sorts names the way people read them: "Portal 2" comes before "Portal 10".
CREATE COLLATION "natural_order" (provider = icu, locale = 'en-u-kn-true');
