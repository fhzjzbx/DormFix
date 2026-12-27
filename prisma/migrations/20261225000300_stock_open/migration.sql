INSERT INTO "AuditEvent" ("id","action","entityType","entityId","afterData","createdAt")
SELECT gen_random_uuid()::text,'STOCK_OPEN','InventoryStock',s.id,jsonb_build_object('delta',s."quantityOnHand",'note','启用库存台账时的余额'),CURRENT_TIMESTAMP FROM "InventoryStock" s
WHERE NOT EXISTS (SELECT 1 FROM "AuditEvent" a WHERE a."entityId"=s.id AND a.action IN ('STOCK_OPEN','STOCK_IN'));
