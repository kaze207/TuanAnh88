/* =====================================================================
   CAR MARKET - Chạy toàn bộ script theo đúng thứ tự trong SSMS
   BẮT BUỘC bật chế độ SQLCMD trước khi chạy:
     Thanh menu Query  ->  bấm "SQLCMD Mode"  (biểu tượng chữ !)
   Sau đó sửa đường dẫn thư mục bên dưới cho đúng máy của bạn rồi bấm Execute (F5).
   Cách khác không cần SQLCMD: mở lần lượt từng file 01 -> 05 và bấm Execute.
   ===================================================================== */
:setvar ScriptDir "C:\car-market\database"

:r $(ScriptDir)\01_create_database.sql
:r $(ScriptDir)\02_schema.sql
:r $(ScriptDir)\03_seed_master.sql
:r $(ScriptDir)\04_seed_admins.sql
:r $(ScriptDir)\05_seed_sample.sql
