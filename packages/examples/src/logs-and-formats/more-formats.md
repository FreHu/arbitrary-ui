# More formats

The other examples each open one file in a common format. These are the formats beside them, each a block as the tool writes it. A block in a markdown page reads as the file would on its own, so each shows what opening such a file shows.

## Logs

Syslog, as a server's system log writes it: a priority, a time, the machine and the program. Lines without a level take their kind from the program.

```log #syslog
Oct 27 09:11:54 web1 CRON[3028]: (root) CMD (/usr/local/bin/backup.sh)
Oct 27 09:52:25 web1 kernel: [20129.790681] TCP: request_sock_TCP: Possible SYN flooding on port 443.
Oct 27 09:58:12 web1 systemd[1]: nginx.service: Main process exited, code=killed, status=9/KILL
Oct 27 10:01:20 web1 kernel: [21177.796065] TCP: request_sock_TCP: Possible SYN flooding on port 443.
Oct 27 10:07:18 web1 sshd[2806]: Failed password for invalid user admin from 192.0.2.66 port 40845 ssh2
Oct 27 10:24:54 web1 sshd[2203]: Accepted publickey for deploy from 203.0.113.7 port 58516 ssh2
Oct 27 10:33:01 web1 sshd[2006]: Accepted publickey for deploy from 203.0.113.7 port 46905 ssh2
Oct 27 10:41:09 web1 sshd[2209]: Accepted publickey for deploy from 203.0.113.7 port 49207 ssh2
Oct 27 10:52:54 web1 CRON[3285]: (root) CMD (/usr/local/bin/backup.sh)
Oct 27 10:53:13 web1 sshd[2476]: Accepted publickey for deploy from 203.0.113.7 port 58890 ssh2
Oct 27 10:54:02 web1 CRON[3535]: (root) CMD (/usr/local/bin/backup.sh)
Oct 27 11:08:04 web1 sshd[2522]: Accepted publickey for deploy from 203.0.113.7 port 59308 ssh2
Oct 27 11:15:36 web1 sshd[2723]: Accepted publickey for deploy from 203.0.113.7 port 52104 ssh2
Oct 27 11:18:18 web1 sshd[2885]: Accepted publickey for deploy from 203.0.113.7 port 43912 ssh2
Oct 27 11:49:57 web1 CRON[3820]: (root) CMD (/usr/local/bin/backup.sh)
Oct 27 12:02:03 web1 sshd[2245]: Accepted publickey for deploy from 203.0.113.7 port 52187 ssh2
Oct 27 12:05:12 web1 sshd[2640]: Failed password for invalid user admin from 192.0.2.66 port 56487 ssh2
Oct 27 12:13:24 web1 sshd[2093]: Accepted publickey for deploy from 203.0.113.7 port 41991 ssh2
Oct 27 12:13:36 web1 sshd[2349]: Accepted publickey for deploy from 203.0.113.7 port 52225 ssh2
Oct 27 12:16:35 web1 sshd[2583]: Accepted publickey for deploy from 203.0.113.7 port 48230 ssh2
Oct 27 12:20:48 web1 sshd[2039]: Failed password for invalid user admin from 192.0.2.66 port 47884 ssh2
Oct 27 12:26:03 web1 sshd[2763]: Accepted publickey for deploy from 203.0.113.7 port 54657 ssh2
Oct 27 12:38:49 web1 sshd[2804]: Accepted publickey for deploy from 203.0.113.7 port 46204 ssh2
Oct 27 12:39:36 web1 systemd[1]: Started Session 187 of User deploy.
Oct 27 12:40:07 web1 systemd[1]: nginx.service: Main process exited, code=killed, status=9/KILL
Oct 27 12:47:33 web1 CRON[3159]: (root) CMD (/usr/local/bin/backup.sh)
Oct 27 12:48:12 web1 CRON[3095]: (root) CMD (/usr/local/bin/backup.sh)
Oct 27 12:52:36 web1 systemd[1]: nginx.service: Scheduled restart job, restart counter is at 1.
Oct 27 12:58:43 web1 sshd[2402]: Failed password for invalid user admin from 192.0.2.66 port 59424 ssh2
Oct 27 12:59:10 web1 sshd[2802]: Accepted publickey for deploy from 203.0.113.7 port 49641 ssh2
Oct 27 12:59:27 web1 kernel: [91203.098996] TCP: request_sock_TCP: Possible SYN flooding on port 443.
Oct 27 13:02:35 web1 systemd[1]: nginx.service: Scheduled restart job, restart counter is at 1.
Oct 27 13:06:04 web1 sshd[2733]: Failed password for invalid user admin from 192.0.2.66 port 57394 ssh2
Oct 27 13:14:39 web1 CRON[3762]: (root) CMD (/usr/local/bin/backup.sh)
Oct 27 13:19:23 web1 sshd[2820]: Accepted publickey for deploy from 203.0.113.7 port 51214 ssh2
Oct 27 13:22:57 web1 sshd[2337]: Accepted publickey for deploy from 203.0.113.7 port 42673 ssh2
Oct 27 13:23:11 web1 sshd[2161]: Failed password for invalid user admin from 192.0.2.66 port 56282 ssh2
Oct 27 13:24:05 web1 kernel: [18848.922930] TCP: request_sock_TCP: Possible SYN flooding on port 443.
Oct 27 13:29:44 web1 CRON[3705]: (root) CMD (/usr/local/bin/backup.sh)
Oct 27 13:33:05 web1 systemd[1]: nginx.service: Scheduled restart job, restart counter is at 1.
Oct 27 13:34:22 web1 CRON[3871]: (root) CMD (/usr/local/bin/backup.sh)
Oct 27 13:35:03 web1 systemd[1]: Started Session 330 of User deploy.
Oct 27 13:35:31 web1 sshd[2897]: Accepted publickey for deploy from 203.0.113.7 port 50145 ssh2
Oct 27 13:51:06 web1 kernel: [45303.786059] TCP: request_sock_TCP: Possible SYN flooding on port 443.
Oct 27 13:51:47 web1 systemd[1]: nginx.service: Scheduled restart job, restart counter is at 1.
Oct 27 13:52:31 web1 kernel: [21896.205423] TCP: request_sock_TCP: Possible SYN flooding on port 443.
Oct 27 13:55:34 web1 sshd[2324]: Accepted publickey for deploy from 203.0.113.7 port 41015 ssh2
Oct 27 14:01:25 web1 sshd[2097]: Accepted publickey for deploy from 203.0.113.7 port 43643 ssh2
Oct 27 14:01:39 web1 sshd[2363]: Failed password for invalid user admin from 192.0.2.66 port 49954 ssh2
Oct 27 14:10:10 web1 sshd[2204]: Failed password for invalid user admin from 192.0.2.66 port 49403 ssh2
Oct 27 14:12:17 web1 sshd[2794]: Accepted publickey for deploy from 203.0.113.7 port 41696 ssh2
Oct 27 14:13:16 web1 systemd[1]: nginx.service: Scheduled restart job, restart counter is at 1.
Oct 27 14:15:30 web1 systemd[1]: nginx.service: Main process exited, code=killed, status=9/KILL
Oct 27 14:17:30 web1 sshd[2888]: Failed password for invalid user admin from 192.0.2.66 port 56341 ssh2
Oct 27 14:19:34 web1 sshd[2125]: Accepted publickey for deploy from 203.0.113.7 port 57822 ssh2
Oct 27 14:24:07 web1 sshd[2107]: Accepted publickey for deploy from 203.0.113.7 port 49421 ssh2
Oct 27 14:30:50 web1 kernel: [26088.808831] TCP: request_sock_TCP: Possible SYN flooding on port 443.
Oct 27 14:33:09 web1 sshd[2350]: Accepted publickey for deploy from 203.0.113.7 port 54048 ssh2
Oct 27 14:35:52 web1 sshd[2777]: Accepted publickey for deploy from 203.0.113.7 port 43033 ssh2
Oct 27 14:40:24 web1 CRON[3239]: (root) CMD (/usr/local/bin/backup.sh)
Oct 27 14:44:18 web1 sshd[2660]: Accepted publickey for deploy from 203.0.113.7 port 43637 ssh2
Oct 27 14:46:23 web1 kernel: [81477.367345] TCP: request_sock_TCP: Possible SYN flooding on port 443.
Oct 27 14:50:59 web1 sshd[2457]: Accepted publickey for deploy from 203.0.113.7 port 43332 ssh2
Oct 27 14:55:26 web1 sshd[2044]: Accepted publickey for deploy from 203.0.113.7 port 46798 ssh2
Oct 27 14:55:45 web1 sshd[2153]: Failed password for invalid user admin from 192.0.2.66 port 44991 ssh2
Oct 27 14:59:32 web1 sshd[2346]: Failed password for invalid user admin from 192.0.2.66 port 51580 ssh2
Oct 27 15:00:04 web1 systemd[1]: nginx.service: Main process exited, code=killed, status=9/KILL
Oct 27 15:02:51 web1 CRON[3615]: (root) CMD (/usr/local/bin/backup.sh)
Oct 27 15:06:21 web1 systemd[1]: Started Session 349 of User deploy.
Oct 27 15:08:46 web1 sshd[2176]: Accepted publickey for deploy from 203.0.113.7 port 58284 ssh2
Oct 27 15:17:49 web1 sshd[2630]: Failed password for invalid user admin from 192.0.2.66 port 40437 ssh2
Oct 27 15:37:16 web1 sshd[2573]: Accepted publickey for deploy from 203.0.113.7 port 47064 ssh2
Oct 27 15:38:52 web1 sshd[2026]: Accepted publickey for deploy from 203.0.113.7 port 50717 ssh2
Oct 27 15:39:15 web1 sshd[2008]: Failed password for invalid user admin from 192.0.2.66 port 48106 ssh2
Oct 27 15:47:05 web1 sshd[2469]: Failed password for invalid user admin from 192.0.2.66 port 57207 ssh2
Oct 27 15:49:00 web1 CRON[3687]: (root) CMD (/usr/local/bin/backup.sh)
Oct 27 15:50:03 web1 sshd[2107]: Accepted publickey for deploy from 203.0.113.7 port 47329 ssh2
Oct 27 15:50:14 web1 systemd[1]: Started Session 120 of User deploy.
Oct 27 16:10:50 web1 CRON[3846]: (root) CMD (/usr/local/bin/backup.sh)
Oct 27 16:13:19 web1 sshd[2231]: Accepted publickey for deploy from 203.0.113.7 port 50818 ssh2
Oct 27 16:16:13 web1 sshd[2369]: Accepted publickey for deploy from 203.0.113.7 port 45844 ssh2
Oct 27 16:37:59 web1 systemd[1]: nginx.service: Main process exited, code=killed, status=9/KILL
Oct 27 16:43:02 web1 systemd[1]: nginx.service: Main process exited, code=killed, status=9/KILL
Oct 27 16:44:14 web1 sshd[2047]: Accepted publickey for deploy from 203.0.113.7 port 43890 ssh2
Oct 27 17:01:56 web1 systemd[1]: Started Session 255 of User deploy.
Oct 27 17:40:18 web1 systemd[1]: nginx.service: Scheduled restart job, restart counter is at 1.
Oct 27 17:59:39 web1 systemd[1]: nginx.service: Main process exited, code=killed, status=9/KILL
Oct 27 18:06:38 web1 CRON[3515]: (root) CMD (/usr/local/bin/backup.sh)
Oct 27 18:20:33 web1 CRON[3045]: (root) CMD (/usr/local/bin/backup.sh)
Oct 27 18:22:39 web1 sshd[2448]: Accepted publickey for deploy from 203.0.113.7 port 44248 ssh2
```

A Java application's log: a time, a level, the thread and the class, and a stack trace kept with the line that threw it.

```log #java-app
2026-10-27 08:55:51,237 INFO  [main] c.e.shop.ShopApplication - Started ShopApplication in 4.82 seconds
2026-10-27 09:55:51,670 WARN  [http-nio-8080-exec-6] c.e.shop.stock.StockClient - Stock service slow: 2357 ms
2026-10-27 11:06:46,341 INFO  [http-nio-8080-exec-7] c.e.shop.order.OrderController - Order 880002 placed
2026-10-27 11:07:28,175 INFO  [http-nio-8080-exec-8] c.e.shop.order.OrderController - Order 880003 placed
2026-10-27 11:09:49,169 INFO  [http-nio-8080-exec-7] c.e.shop.order.OrderController - Order 880004 placed
2026-10-27 11:16:10,753 INFO  [http-nio-8080-exec-5] c.e.shop.order.OrderController - Order 880005 placed
2026-10-27 11:26:30,767 WARN  [http-nio-8080-exec-1] c.e.shop.stock.StockClient - Stock service slow: 1673 ms
2026-10-27 11:32:15,757 DEBUG [http-nio-8080-exec-7] c.e.shop.cart.CartService - Cart 3350 has 3 items
2026-10-27 11:52:40,738 INFO  [http-nio-8080-exec-5] c.e.shop.order.OrderController - Order 880008 placed
2026-10-27 11:55:11,692 DEBUG [http-nio-8080-exec-7] c.e.shop.cart.CartService - Cart 81930 has 3 items
2026-10-27 12:05:23,913 INFO  [http-nio-8080-exec-8] c.e.shop.order.OrderController - Order 880010 placed
2026-10-27 12:17:21,388 INFO  [http-nio-8080-exec-4] c.e.shop.order.OrderController - Order 880011 placed
2026-10-27 12:30:11,050 DEBUG [http-nio-8080-exec-4] c.e.shop.cart.CartService - Cart 21605 has 5 items
2026-10-27 12:31:47,985 INFO  [http-nio-8080-exec-3] c.e.shop.order.OrderController - Order 880013 placed
2026-10-27 12:48:18,715 INFO  [http-nio-8080-exec-8] c.e.shop.order.OrderController - Order 880014 placed
2026-10-27 12:53:57,477 INFO  [http-nio-8080-exec-3] c.e.shop.order.OrderController - Order 880015 placed
2026-10-27 12:57:53,702 INFO  [http-nio-8080-exec-7] c.e.shop.order.OrderController - Order 880016 placed
2026-10-27 12:59:15,478 WARN  [http-nio-8080-exec-3] c.e.shop.stock.StockClient - Stock service slow: 1623 ms
2026-10-27 13:00:01,533 INFO  [http-nio-8080-exec-8] c.e.shop.order.OrderController - Order 880018 placed
2026-10-27 13:03:35,914 INFO  [http-nio-8080-exec-4] c.e.shop.order.OrderController - Order 880019 placed
2026-10-27 13:03:58,536 ERROR [http-nio-8080-exec-6] c.e.shop.pay.PaymentService - Charge failed for order 880020
java.lang.IllegalStateException: card declined: insufficient funds
	at c.e.shop.pay.PaymentService.charge(PaymentService.java:118)
	at c.e.shop.pay.PaymentController.pay(PaymentController.java:54)
	at org.springframework.web.servlet.FrameworkServlet.service(FrameworkServlet.java:885)
2026-10-27 13:07:10,364 INFO  [http-nio-8080-exec-3] c.e.shop.order.OrderController - Order 880021 placed
2026-10-27 13:12:39,998 INFO  [http-nio-8080-exec-8] c.e.shop.order.OrderController - Order 880022 placed
2026-10-27 13:22:56,707 INFO  [http-nio-8080-exec-3] c.e.shop.order.OrderController - Order 880023 placed
2026-10-27 13:23:41,395 INFO  [http-nio-8080-exec-7] c.e.shop.order.OrderController - Order 880024 placed
2026-10-27 13:26:44,303 ERROR [http-nio-8080-exec-7] c.e.shop.pay.PaymentService - Charge failed for order 880025
java.lang.IllegalStateException: card declined: insufficient funds
	at c.e.shop.pay.PaymentService.charge(PaymentService.java:118)
	at c.e.shop.pay.PaymentController.pay(PaymentController.java:54)
	at org.springframework.web.servlet.FrameworkServlet.service(FrameworkServlet.java:885)
2026-10-27 13:37:16,189 INFO  [http-nio-8080-exec-6] c.e.shop.order.OrderController - Order 880026 placed
2026-10-27 13:45:06,789 INFO  [http-nio-8080-exec-4] c.e.shop.order.OrderController - Order 880027 placed
2026-10-27 13:47:18,443 INFO  [http-nio-8080-exec-5] c.e.shop.order.OrderController - Order 880028 placed
2026-10-27 13:51:17,989 DEBUG [http-nio-8080-exec-8] c.e.shop.cart.CartService - Cart 39565 has 5 items
2026-10-27 13:52:47,849 INFO  [http-nio-8080-exec-7] c.e.shop.order.OrderController - Order 880030 placed
2026-10-27 13:58:33,411 WARN  [http-nio-8080-exec-5] c.e.shop.stock.StockClient - Stock service slow: 1265 ms
2026-10-27 14:03:10,868 DEBUG [http-nio-8080-exec-2] c.e.shop.cart.CartService - Cart 52169 has 6 items
2026-10-27 14:07:19,782 INFO  [http-nio-8080-exec-6] c.e.shop.order.OrderController - Order 880033 placed
2026-10-27 14:13:13,400 DEBUG [http-nio-8080-exec-6] c.e.shop.cart.CartService - Cart 10117 has 3 items
2026-10-27 14:13:52,322 INFO  [http-nio-8080-exec-6] c.e.shop.order.OrderController - Order 880035 placed
2026-10-27 14:17:35,449 DEBUG [http-nio-8080-exec-7] c.e.shop.cart.CartService - Cart 68697 has 4 items
2026-10-27 14:19:28,046 WARN  [http-nio-8080-exec-4] c.e.shop.stock.StockClient - Stock service slow: 2429 ms
2026-10-27 14:24:56,190 INFO  [http-nio-8080-exec-1] c.e.shop.order.OrderController - Order 880038 placed
2026-10-27 14:26:21,347 DEBUG [http-nio-8080-exec-5] c.e.shop.cart.CartService - Cart 62958 has 5 items
2026-10-27 14:37:08,823 INFO  [http-nio-8080-exec-7] c.e.shop.order.OrderController - Order 880040 placed
2026-10-27 14:37:53,718 INFO  [http-nio-8080-exec-5] c.e.shop.order.OrderController - Order 880041 placed
2026-10-27 14:40:46,142 ERROR [http-nio-8080-exec-5] c.e.shop.pay.PaymentService - Charge failed for order 880042
java.lang.IllegalStateException: card declined: insufficient funds
	at c.e.shop.pay.PaymentService.charge(PaymentService.java:118)
	at c.e.shop.pay.PaymentController.pay(PaymentController.java:54)
	at org.springframework.web.servlet.FrameworkServlet.service(FrameworkServlet.java:885)
2026-10-27 14:48:41,534 WARN  [http-nio-8080-exec-5] c.e.shop.stock.StockClient - Stock service slow: 1806 ms
2026-10-27 14:55:39,774 INFO  [http-nio-8080-exec-1] c.e.shop.order.OrderController - Order 880044 placed
2026-10-27 14:59:02,526 INFO  [http-nio-8080-exec-4] c.e.shop.order.OrderController - Order 880045 placed
2026-10-27 15:12:17,320 INFO  [http-nio-8080-exec-6] c.e.shop.order.OrderController - Order 880046 placed
2026-10-27 15:12:31,727 INFO  [http-nio-8080-exec-7] c.e.shop.order.OrderController - Order 880047 placed
2026-10-27 15:20:38,794 INFO  [http-nio-8080-exec-7] c.e.shop.order.OrderController - Order 880048 placed
2026-10-27 15:29:46,114 INFO  [http-nio-8080-exec-8] c.e.shop.order.OrderController - Order 880049 placed
2026-10-27 15:30:51,633 INFO  [http-nio-8080-exec-8] c.e.shop.order.OrderController - Order 880050 placed
2026-10-27 15:45:31,158 INFO  [http-nio-8080-exec-4] c.e.shop.order.OrderController - Order 880051 placed
2026-10-27 15:53:06,150 INFO  [http-nio-8080-exec-3] c.e.shop.order.OrderController - Order 880052 placed
2026-10-27 15:56:53,922 INFO  [http-nio-8080-exec-5] c.e.shop.order.OrderController - Order 880053 placed
2026-10-27 16:11:45,056 INFO  [http-nio-8080-exec-4] c.e.shop.order.OrderController - Order 880054 placed
2026-10-27 16:23:07,130 INFO  [http-nio-8080-exec-5] c.e.shop.order.OrderController - Order 880055 placed
2026-10-27 16:24:02,443 INFO  [http-nio-8080-exec-7] c.e.shop.order.OrderController - Order 880056 placed
2026-10-27 16:30:45,338 INFO  [http-nio-8080-exec-3] c.e.shop.order.OrderController - Order 880057 placed
2026-10-27 16:49:32,811 INFO  [http-nio-8080-exec-6] c.e.shop.order.OrderController - Order 880058 placed
2026-10-27 17:02:43,517 INFO  [http-nio-8080-exec-4] c.e.shop.order.OrderController - Order 880059 placed
2026-10-27 17:03:34,051 INFO  [http-nio-8080-exec-4] c.e.shop.order.OrderController - Order 880060 placed
2026-10-27 17:11:31,979 INFO  [http-nio-8080-exec-4] c.e.shop.order.OrderController - Order 880061 placed
2026-10-27 17:16:53,166 INFO  [http-nio-8080-exec-7] c.e.shop.order.OrderController - Order 880062 placed
2026-10-27 17:24:17,535 INFO  [http-nio-8080-exec-7] c.e.shop.order.OrderController - Order 880063 placed
2026-10-27 17:28:31,207 DEBUG [http-nio-8080-exec-7] c.e.shop.cart.CartService - Cart 36275 has 3 items
2026-10-27 17:34:59,017 INFO  [http-nio-8080-exec-4] c.e.shop.order.OrderController - Order 880065 placed
2026-10-27 17:49:51,834 DEBUG [http-nio-8080-exec-2] c.e.shop.cart.CartService - Cart 77949 has 2 items
2026-10-27 18:21:31,745 INFO  [http-nio-8080-exec-6] c.e.shop.order.OrderController - Order 880067 placed
2026-10-27 18:27:16,678 INFO  [http-nio-8080-exec-7] c.e.shop.order.OrderController - Order 880068 placed
2026-10-27 19:09:34,345 WARN  [http-nio-8080-exec-2] c.e.shop.stock.StockClient - Stock service slow: 1810 ms
```

logfmt, as Go and Heroku services write it: `key=value` pairs, each key a column.

```log #logfmt
time=2026-10-27T10:23:56.815Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=51ms user_id=u_8824
time=2026-10-27T10:32:03.482Z level=INFO msg="request handled" method=GET path=/v1/convert status=200 duration=82ms user_id=u_3576
time=2026-10-27T10:51:41.262Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=274ms user_id=u_8964
time=2026-10-27T10:55:29.383Z level=ERROR msg="upstream rates feed unavailable" method=GET path=/v1/convert status=503 duration=202ms user_id=u_1789
time=2026-10-27T11:02:10.048Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=27ms user_id=u_5738
time=2026-10-27T11:02:59.575Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=46ms user_id=u_9916
time=2026-10-27T11:06:56.109Z level=ERROR msg="upstream rates feed unavailable" method=GET path=/v1/convert status=503 duration=7ms user_id=u_9531
time=2026-10-27T11:11:37.649Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=80ms user_id=u_4131
time=2026-10-27T11:14:21.214Z level=ERROR msg="upstream rates feed unavailable" method=GET path=/v1/quotes status=503 duration=71ms user_id=u_9454
time=2026-10-27T11:17:59.222Z level=ERROR msg="upstream rates feed unavailable" method=GET path=/v1/quotes status=503 duration=89ms user_id=u_2270
time=2026-10-27T11:18:06.082Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=7ms user_id=u_8856
time=2026-10-27T11:28:16.400Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=21ms user_id=u_3848
time=2026-10-27T11:29:23.944Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=11ms user_id=u_4440
time=2026-10-27T11:33:35.605Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=18ms user_id=u_5501
time=2026-10-27T11:35:24.089Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=4ms user_id=u_2762
time=2026-10-27T11:56:43.434Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=87ms user_id=u_4613
time=2026-10-27T12:02:58.015Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=25ms user_id=u_8126
time=2026-10-27T12:04:10.655Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=20ms user_id=u_6970
time=2026-10-27T12:04:50.331Z level=INFO msg="request handled" method=GET path=/v1/convert status=200 duration=163ms user_id=u_9322
time=2026-10-27T12:06:49.089Z level=INFO msg="request handled" method=GET path=/v1/rates status=200 duration=272ms user_id=u_4989
time=2026-10-27T12:07:25.078Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=36ms user_id=u_7312
time=2026-10-27T12:07:42.878Z level=WARN msg="request handled" method=GET path=/v1/quotes status=200 duration=260ms user_id=u_7151
time=2026-10-27T12:10:06.348Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=160ms user_id=u_1841
time=2026-10-27T12:17:01.488Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=177ms user_id=u_1663
time=2026-10-27T12:20:21.038Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=12ms user_id=u_3955
time=2026-10-27T12:26:43.140Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=217ms user_id=u_2387
time=2026-10-27T12:32:45.165Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=256ms user_id=u_1961
time=2026-10-27T12:32:59.304Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=98ms user_id=u_9642
time=2026-10-27T12:35:02.576Z level=WARN msg="request handled" method=GET path=/v1/quotes status=200 duration=228ms user_id=u_3943
time=2026-10-27T12:42:41.446Z level=INFO msg="request handled" method=GET path=/v1/convert status=200 duration=8ms user_id=u_6749
time=2026-10-27T12:43:57.824Z level=WARN msg="request handled" method=GET path=/v1/quotes status=200 duration=7ms user_id=u_3376
time=2026-10-27T12:47:50.085Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=192ms user_id=u_6545
time=2026-10-27T12:49:19.121Z level=INFO msg="request handled" method=GET path=/v1/rates status=200 duration=303ms user_id=u_7995
time=2026-10-27T12:51:22.020Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=41ms user_id=u_7816
time=2026-10-27T12:52:19.833Z level=ERROR msg="upstream rates feed unavailable" method=GET path=/v1/quotes status=503 duration=237ms user_id=u_5435
time=2026-10-27T12:54:40.073Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=70ms user_id=u_7475
time=2026-10-27T12:56:16.878Z level=ERROR msg="upstream rates feed unavailable" method=GET path=/v1/quotes status=503 duration=285ms user_id=u_5086
time=2026-10-27T12:58:13.003Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=29ms user_id=u_4010
time=2026-10-27T12:58:45.688Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=148ms user_id=u_4081
time=2026-10-27T13:05:41.823Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=4ms user_id=u_1737
time=2026-10-27T13:05:49.587Z level=WARN msg="request handled" method=GET path=/v1/quotes status=200 duration=147ms user_id=u_5636
time=2026-10-27T13:06:51.249Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=39ms user_id=u_5816
time=2026-10-27T13:08:21.493Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=89ms user_id=u_7709
time=2026-10-27T13:10:46.204Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=235ms user_id=u_2501
time=2026-10-27T13:13:14.147Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=11ms user_id=u_7602
time=2026-10-27T13:15:52.496Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=188ms user_id=u_7814
time=2026-10-27T13:18:14.580Z level=INFO msg="request handled" method=GET path=/v1/rates status=200 duration=168ms user_id=u_5857
time=2026-10-27T13:22:41.658Z level=WARN msg="request handled" method=GET path=/v1/quotes status=200 duration=26ms user_id=u_8324
time=2026-10-27T13:24:04.918Z level=INFO msg="request handled" method=GET path=/v1/rates status=200 duration=218ms user_id=u_9926
time=2026-10-27T13:24:12.882Z level=INFO msg="request handled" method=GET path=/v1/rates status=200 duration=255ms user_id=u_8349
time=2026-10-27T13:25:01.561Z level=INFO msg="request handled" method=GET path=/v1/rates status=200 duration=266ms user_id=u_3911
time=2026-10-27T13:25:32.118Z level=ERROR msg="upstream rates feed unavailable" method=GET path=/v1/quotes status=503 duration=8ms user_id=u_7236
time=2026-10-27T13:28:04.002Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=6ms user_id=u_3593
time=2026-10-27T13:31:17.386Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=136ms user_id=u_1308
time=2026-10-27T13:34:04.958Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=21ms user_id=u_9666
time=2026-10-27T13:34:53.254Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=100ms user_id=u_6548
time=2026-10-27T13:35:13.166Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=13ms user_id=u_3090
time=2026-10-27T13:35:35.522Z level=INFO msg="request handled" method=GET path=/v1/rates status=200 duration=290ms user_id=u_9881
time=2026-10-27T13:39:15.130Z level=ERROR msg="upstream rates feed unavailable" method=GET path=/v1/quotes status=503 duration=94ms user_id=u_3794
time=2026-10-27T13:43:34.235Z level=INFO msg="request handled" method=GET path=/v1/convert status=200 duration=9ms user_id=u_2482
time=2026-10-27T13:45:42.575Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=24ms user_id=u_3262
time=2026-10-27T13:46:24.226Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=4ms user_id=u_6070
time=2026-10-27T13:54:36.830Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=114ms user_id=u_4151
time=2026-10-27T14:00:49.191Z level=INFO msg="request handled" method=GET path=/v1/rates status=200 duration=249ms user_id=u_3747
time=2026-10-27T14:01:25.904Z level=INFO msg="request handled" method=GET path=/v1/rates status=200 duration=232ms user_id=u_9578
time=2026-10-27T14:01:30.166Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=47ms user_id=u_1672
time=2026-10-27T14:02:07.294Z level=INFO msg="request handled" method=GET path=/v1/rates status=200 duration=48ms user_id=u_4071
time=2026-10-27T14:05:18.013Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=272ms user_id=u_9506
time=2026-10-27T14:07:42.061Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=4ms user_id=u_9406
time=2026-10-27T14:09:05.218Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=169ms user_id=u_9231
time=2026-10-27T14:10:46.408Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=122ms user_id=u_1374
time=2026-10-27T14:12:58.144Z level=ERROR msg="upstream rates feed unavailable" method=GET path=/v1/rates status=503 duration=28ms user_id=u_7759
time=2026-10-27T14:13:10.446Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=44ms user_id=u_5572
time=2026-10-27T14:13:52.998Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=37ms user_id=u_3250
time=2026-10-27T14:17:32.157Z level=ERROR msg="upstream rates feed unavailable" method=GET path=/v1/quotes status=503 duration=214ms user_id=u_5788
time=2026-10-27T14:22:22.467Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=5ms user_id=u_8352
time=2026-10-27T14:22:53.411Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=57ms user_id=u_1951
time=2026-10-27T14:30:03.328Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=5ms user_id=u_9496
time=2026-10-27T14:32:10.242Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=11ms user_id=u_5696
time=2026-10-27T14:34:05.288Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=76ms user_id=u_2468
time=2026-10-27T14:39:36.376Z level=INFO msg="request handled" method=GET path=/v1/convert status=200 duration=96ms user_id=u_9037
time=2026-10-27T14:40:40.958Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=233ms user_id=u_6559
time=2026-10-27T14:42:59.816Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=27ms user_id=u_6461
time=2026-10-27T14:43:57.205Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=30ms user_id=u_7702
time=2026-10-27T14:46:13.126Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=25ms user_id=u_1419
time=2026-10-27T14:55:21.065Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=152ms user_id=u_4700
time=2026-10-27T15:02:51.592Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=4ms user_id=u_9398
time=2026-10-27T15:03:28.091Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=129ms user_id=u_2112
time=2026-10-27T15:06:46.921Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=217ms user_id=u_3028
time=2026-10-27T15:11:32.037Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=45ms user_id=u_9881
time=2026-10-27T15:14:47.987Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=101ms user_id=u_7219
time=2026-10-27T15:15:47.123Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=54ms user_id=u_8189
time=2026-10-27T15:17:33.506Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=96ms user_id=u_5167
time=2026-10-27T15:19:53.675Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=176ms user_id=u_1129
time=2026-10-27T15:31:11.423Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=25ms user_id=u_9630
time=2026-10-27T15:31:17.909Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=5ms user_id=u_8666
time=2026-10-27T15:31:42.639Z level=INFO msg="request handled" method=GET path=/v1/convert status=200 duration=17ms user_id=u_7864
time=2026-10-27T15:32:48.619Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=50ms user_id=u_6493
time=2026-10-27T15:37:03.733Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=180ms user_id=u_3441
time=2026-10-27T15:39:31.026Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=19ms user_id=u_9002
time=2026-10-27T15:45:28.297Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=126ms user_id=u_4528
time=2026-10-27T15:47:42.596Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=37ms user_id=u_9069
time=2026-10-27T15:50:23.146Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=21ms user_id=u_2584
time=2026-10-27T15:55:22.855Z level=INFO msg="request handled" method=GET path=/v1/convert status=200 duration=91ms user_id=u_9871
time=2026-10-27T16:05:58.367Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=5ms user_id=u_3417
time=2026-10-27T16:09:51.648Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=289ms user_id=u_1048
time=2026-10-27T16:18:37.290Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=273ms user_id=u_3669
time=2026-10-27T16:33:26.306Z level=INFO msg="request handled" method=GET path=/v1/convert status=200 duration=34ms user_id=u_6245
time=2026-10-27T16:34:09.903Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=110ms user_id=u_1701
time=2026-10-27T16:35:31.608Z level=INFO msg="request handled" method=GET path=/v1/convert status=200 duration=134ms user_id=u_1970
time=2026-10-27T16:37:39.098Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=11ms user_id=u_6979
time=2026-10-27T16:46:58.778Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=27ms user_id=u_5889
time=2026-10-27T16:51:11.779Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=18ms user_id=u_1107
time=2026-10-27T16:52:16.053Z level=INFO msg="request handled" method=GET path=/v1/convert status=200 duration=18ms user_id=u_3667
time=2026-10-27T17:07:18.337Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=49ms user_id=u_4036
time=2026-10-27T17:21:14.045Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=77ms user_id=u_8347
time=2026-10-27T17:31:28.588Z level=WARN msg="request handled" method=GET path=/v1/quotes status=200 duration=6ms user_id=u_3443
time=2026-10-27T17:48:08.616Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=250ms user_id=u_4567
time=2026-10-27T17:53:50.270Z level=INFO msg="request handled" method=GET path=/v1/convert status=200 duration=45ms user_id=u_6138
time=2026-10-27T18:06:08.249Z level=INFO msg="request handled" method=GET path=/v1/quotes status=200 duration=7ms user_id=u_4754
```

## XML

A sitemap, a flat list of a site's pages with when each changed.

```xml #sitemap
<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://shop.example.com/</loc>
    <lastmod>2026-10-31</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>https://shop.example.com/products/desks</loc>
    <lastmod>2026-11-07</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://shop.example.com/products/chairs</loc>
    <lastmod>2026-11-03</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://shop.example.com/products/lamps</loc>
    <lastmod>2026-10-23</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://shop.example.com/products/shelves</loc>
    <lastmod>2026-10-26</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://shop.example.com/products/monitor-arms</loc>
    <lastmod>2026-10-13</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://shop.example.com/products/cable-trays</loc>
    <lastmod>2026-10-14</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://shop.example.com/products/footrests</loc>
    <lastmod>2026-10-27</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://shop.example.com/products/whiteboards</loc>
    <lastmod>2026-10-14</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://shop.example.com/guides/standing-desk-setup</loc>
    <lastmod>2026-10-05</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>
  <url>
    <loc>https://shop.example.com/guides/choosing-a-chair</loc>
    <lastmod>2026-10-08</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>
  <url>
    <loc>https://shop.example.com/guides/lighting-your-desk</loc>
    <lastmod>2026-11-06</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>
  <url>
    <loc>https://shop.example.com/guides/cable-management</loc>
    <lastmod>2026-10-05</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>
  <url>
    <loc>https://shop.example.com/guides/small-office-layouts</loc>
    <lastmod>2026-10-30</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>
  <url>
    <loc>https://shop.example.com/help/shipping</loc>
    <lastmod>2026-10-02</lastmod>
    <changefreq>yearly</changefreq>
    <priority>0.4</priority>
  </url>
  <url>
    <loc>https://shop.example.com/help/returns</loc>
    <lastmod>2026-06-21</lastmod>
    <changefreq>yearly</changefreq>
    <priority>0.4</priority>
  </url>
  <url>
    <loc>https://shop.example.com/help/warranty</loc>
    <lastmod>2026-09-13</lastmod>
    <changefreq>yearly</changefreq>
    <priority>0.4</priority>
  </url>
  <url>
    <loc>https://shop.example.com/help/assembly</loc>
    <lastmod>2026-06-28</lastmod>
    <changefreq>yearly</changefreq>
    <priority>0.4</priority>
  </url>
  <url>
    <loc>https://shop.example.com/help/contact</loc>
    <lastmod>2026-03-21</lastmod>
    <changefreq>yearly</changefreq>
    <priority>0.4</priority>
  </url>
  <url>
    <loc>https://shop.example.com/about/</loc>
    <lastmod>2026-09-25</lastmod>
    <changefreq>yearly</changefreq>
    <priority>0.3</priority>
  </url>
  <url>
    <loc>https://shop.example.com/about/careers</loc>
    <lastmod>2026-07-26</lastmod>
    <changefreq>yearly</changefreq>
    <priority>0.3</priority>
  </url>
  <url>
    <loc>https://shop.example.com/about/press</loc>
    <lastmod>2026-03-29</lastmod>
    <changefreq>yearly</changefreq>
    <priority>0.3</priority>
  </url>
</urlset>
```

A Maven build file: nested, with comments, which show as notes on the elements they sit above.

```xml #maven-pom
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>
  <!-- What other projects depend on this one by -->
  <groupId>org.example.shop</groupId>
  <artifactId>orders-service</artifactId>
  <version>2.4.0-SNAPSHOT</version>
  <packaging>jar</packaging>
  <name>Orders service</name>
  <!-- Versions used in more than one place below -->
  <properties>
    <java.version>21</java.version>
    <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
    <spring-boot.version>3.3.5</spring-boot.version>
    <testcontainers.version>1.20.3</testcontainers.version>
  </properties>
  <dependencies>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-web</artifactId>
      <version>${spring-boot.version}</version>
    </dependency>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-data-jpa</artifactId>
      <version>${spring-boot.version}</version>
    </dependency>
    <dependency>
      <groupId>org.postgresql</groupId>
      <artifactId>postgresql</artifactId>
      <version>42.7.4</version>
      <scope>runtime</scope>
    </dependency>
    <dependency>
      <groupId>com.fasterxml.jackson.datatype</groupId>
      <artifactId>jackson-datatype-jsr310</artifactId>
      <version>2.18.1</version>
    </dependency>
    <!-- Only on the test classpath: not shipped -->
    <dependency>
      <groupId>org.junit.jupiter</groupId>
      <artifactId>junit-jupiter</artifactId>
      <version>5.11.3</version>
      <scope>test</scope>
    </dependency>
    <dependency>
      <groupId>org.testcontainers</groupId>
      <artifactId>postgresql</artifactId>
      <version>${testcontainers.version}</version>
      <scope>test</scope>
    </dependency>
    <dependency>
      <groupId>org.mockito</groupId>
      <artifactId>mockito-core</artifactId>
      <version>5.14.2</version>
      <scope>test</scope>
    </dependency>
  </dependencies>
  <build>
    <plugins>
      <plugin>
        <groupId>org.apache.maven.plugins</groupId>
        <artifactId>maven-compiler-plugin</artifactId>
        <version>3.13.0</version>
        <configuration>
          <release>${java.version}</release>
          <parameters>true</parameters>
        </configuration>
      </plugin>
      <plugin>
        <groupId>org.apache.maven.plugins</groupId>
        <artifactId>maven-surefire-plugin</artifactId>
        <version>3.5.2</version>
        <configuration>
          <includes>
            <include>**/*Test.java</include>
          </includes>
          <redirectTestOutputToFile>true</redirectTestOutputToFile>
        </configuration>
      </plugin>
      <plugin>
        <groupId>org.apache.maven.plugins</groupId>
        <artifactId>maven-failsafe-plugin</artifactId>
        <version>3.5.2</version>
        <configuration>
          <includes>
            <include>**/*IT.java</include>
          </includes>
        </configuration>
      </plugin>
    </plugins>
  </build>
</project>
```

## Database exports

MongoDB, DynamoDB and Firestore tag each value with its type. The page reads the values: numbers sort as numbers, times format as times, and an integer too big for a JavaScript number stays exact. MongoDB's export, with `$date`, `$numberDecimal` and `$numberLong`:

```json #mongodb
[
	{
		"_id": {
			"$oid": "e6f1a2c3b4d5e6f7a8100000"
		},
		"orderNumber": "ORD-202600001",
		"customer": "Ann Berg",
		"status": "cancelled",
		"items": 1,
		"total": {
			"$numberDecimal": "1830.91"
		},
		"currency": "EUR",
		"createdAt": {
			"$date": "2026-01-15T20:52:28.608Z"
		},
		"sequence": {
			"$numberLong": "9007199254740993"
		}
	},
	{
		"_id": {
			"$oid": "e6f1a2c3b4d5e6f7a8100001"
		},
		"orderNumber": "ORD-202600002",
		"customer": "Jan Horvat",
		"status": "shipped",
		"items": 3,
		"total": {
			"$numberDecimal": "915.17"
		},
		"currency": "CZK",
		"createdAt": {
			"$date": {
				"$numberLong": "1786090820809"
			}
		},
		"sequence": {
			"$numberLong": "9007199254740994"
		}
	},
	{
		"_id": {
			"$oid": "e6f1a2c3b4d5e6f7a8100002"
		},
		"orderNumber": "ORD-202600003",
		"customer": "Bob Silva",
		"status": "shipped",
		"items": 1,
		"total": {
			"$numberDecimal": "1403.02"
		},
		"currency": "USD",
		"createdAt": {
			"$date": "2026-04-11T06:31:08.263Z"
		},
		"sequence": {
			"$numberLong": "9007199254740995"
		}
	},
	{
		"_id": {
			"$oid": "e6f1a2c3b4d5e6f7a8100003"
		},
		"orderNumber": "ORD-202600004",
		"customer": "Jan Novak",
		"status": "shipped",
		"items": 1,
		"total": {
			"$numberDecimal": "32.50"
		},
		"currency": "CZK",
		"createdAt": {
			"$date": "2026-08-05T09:24:34.186Z"
		},
		"sequence": {
			"$numberLong": "9007199254740996"
		}
	},
	{
		"_id": {
			"$oid": "e6f1a2c3b4d5e6f7a8100004"
		},
		"orderNumber": "ORD-202600005",
		"customer": "Dan Berg",
		"status": "paid",
		"items": 2,
		"total": {
			"$numberDecimal": "244.55"
		},
		"currency": "EUR",
		"createdAt": {
			"$date": "2026-07-19T06:32:30.362Z"
		},
		"sequence": {
			"$numberLong": "9007199254740997"
		}
	},
	{
		"_id": {
			"$oid": "e6f1a2c3b4d5e6f7a8100005"
		},
		"orderNumber": "ORD-202600006",
		"customer": "Ann Silva",
		"status": "delivered",
		"items": 9,
		"total": {
			"$numberDecimal": "587.00"
		},
		"currency": "EUR",
		"createdAt": {
			"$date": "2026-03-13T00:52:58.594Z"
		},
		"sequence": {
			"$numberLong": "9007199254740998"
		}
	}
]
```

DynamoDB's Scan, every value under its type's letter:

```json #dynamodb
{
	"Items": [
		{
			"pk": {
				"S": "ORDER#ORD-202600001"
			},
			"customer": {
				"S": "Ann Berg"
			},
			"status": {
				"S": "cancelled"
			},
			"items": {
				"N": "1"
			},
			"total": {
				"N": "1830.91"
			},
			"currency": {
				"S": "EUR"
			},
			"createdAt": {
				"S": "2026-01-15T20:52:28.608Z"
			},
			"express": {
				"BOOL": true
			},
			"note": {
				"S": "Leave at the door"
			},
			"address": {
				"M": {
					"city": {
						"S": "Vienna"
					},
					"country": {
						"S": "CZ"
					}
				}
			}
		},
		{
			"pk": {
				"S": "ORDER#ORD-202600002"
			},
			"customer": {
				"S": "Jan Horvat"
			},
			"status": {
				"S": "shipped"
			},
			"items": {
				"N": "3"
			},
			"total": {
				"N": "915.17"
			},
			"currency": {
				"S": "CZK"
			},
			"createdAt": {
				"S": "2026-08-07T08:20:20.809Z"
			},
			"express": {
				"BOOL": false
			},
			"note": {
				"NULL": true
			},
			"address": {
				"M": {
					"city": {
						"S": "Vienna"
					},
					"country": {
						"S": "CZ"
					}
				}
			}
		},
		{
			"pk": {
				"S": "ORDER#ORD-202600003"
			},
			"customer": {
				"S": "Bob Silva"
			},
			"status": {
				"S": "shipped"
			},
			"items": {
				"N": "1"
			},
			"total": {
				"N": "1403.02"
			},
			"currency": {
				"S": "USD"
			},
			"createdAt": {
				"S": "2026-04-11T06:31:08.263Z"
			},
			"express": {
				"BOOL": true
			},
			"note": {
				"S": "Leave at the door"
			},
			"address": {
				"M": {
					"city": {
						"S": "Brno"
					},
					"country": {
						"S": "CZ"
					}
				}
			}
		},
		{
			"pk": {
				"S": "ORDER#ORD-202600004"
			},
			"customer": {
				"S": "Jan Novak"
			},
			"status": {
				"S": "shipped"
			},
			"items": {
				"N": "1"
			},
			"total": {
				"N": "32.50"
			},
			"currency": {
				"S": "CZK"
			},
			"createdAt": {
				"S": "2026-08-05T09:24:34.186Z"
			},
			"express": {
				"BOOL": true
			},
			"note": {
				"S": "Leave at the door"
			},
			"address": {
				"M": {
					"city": {
						"S": "Brno"
					},
					"country": {
						"S": "CZ"
					}
				}
			}
		},
		{
			"pk": {
				"S": "ORDER#ORD-202600005"
			},
			"customer": {
				"S": "Dan Berg"
			},
			"status": {
				"S": "paid"
			},
			"items": {
				"N": "2"
			},
			"total": {
				"N": "244.55"
			},
			"currency": {
				"S": "EUR"
			},
			"createdAt": {
				"S": "2026-07-19T06:32:30.362Z"
			},
			"express": {
				"BOOL": false
			},
			"note": {
				"NULL": true
			},
			"address": {
				"M": {
					"city": {
						"S": "Prague"
					},
					"country": {
						"S": "CZ"
					}
				}
			}
		},
		{
			"pk": {
				"S": "ORDER#ORD-202600006"
			},
			"customer": {
				"S": "Ann Silva"
			},
			"status": {
				"S": "delivered"
			},
			"items": {
				"N": "9"
			},
			"total": {
				"N": "587.00"
			},
			"currency": {
				"S": "EUR"
			},
			"createdAt": {
				"S": "2026-03-13T00:52:58.594Z"
			},
			"express": {
				"BOOL": false
			},
			"note": {
				"NULL": true
			},
			"address": {
				"M": {
					"city": {
						"S": "Vienna"
					},
					"country": {
						"S": "CZ"
					}
				}
			}
		}
	],
	"Count": 6,
	"ScannedCount": 6
}
```

Firestore's documents:

```json #firestore
{
	"documents": [
		{
			"name": "projects/shop/databases/(default)/documents/orders/ORD-202600001",
			"fields": {
				"customer": {
					"stringValue": "Ann Berg"
				},
				"status": {
					"stringValue": "cancelled"
				},
				"items": {
					"integerValue": "1"
				},
				"total": {
					"doubleValue": 1830.91
				},
				"currency": {
					"stringValue": "EUR"
				},
				"placedAt": {
					"timestampValue": "2026-01-15T20:52:28.608Z"
				},
				"express": {
					"booleanValue": true
				},
				"shipTo": {
					"geoPointValue": {
						"latitude": 50.0755,
						"longitude": 14.4378
					}
				},
				"tags": {
					"arrayValue": {
						"values": [
							{
								"stringValue": "express"
							}
						]
					}
				}
			},
			"createTime": "2026-01-15T20:52:28.608Z",
			"updateTime": "2026-01-15T20:52:28.608Z"
		},
		{
			"name": "projects/shop/databases/(default)/documents/orders/ORD-202600002",
			"fields": {
				"customer": {
					"stringValue": "Jan Horvat"
				},
				"status": {
					"stringValue": "shipped"
				},
				"items": {
					"integerValue": "3"
				},
				"total": {
					"doubleValue": 915.17
				},
				"currency": {
					"stringValue": "CZK"
				},
				"placedAt": {
					"timestampValue": "2026-08-07T08:20:20.809Z"
				},
				"express": {
					"booleanValue": false
				},
				"shipTo": {
					"geoPointValue": {
						"latitude": 49.1951,
						"longitude": 16.6068
					}
				},
				"tags": {
					"arrayValue": {}
				}
			},
			"createTime": "2026-08-07T08:20:20.809Z",
			"updateTime": "2026-08-07T08:20:20.809Z"
		},
		{
			"name": "projects/shop/databases/(default)/documents/orders/ORD-202600003",
			"fields": {
				"customer": {
					"stringValue": "Bob Silva"
				},
				"status": {
					"stringValue": "shipped"
				},
				"items": {
					"integerValue": "1"
				},
				"total": {
					"doubleValue": 1403.02
				},
				"currency": {
					"stringValue": "USD"
				},
				"placedAt": {
					"timestampValue": "2026-04-11T06:31:08.263Z"
				},
				"express": {
					"booleanValue": true
				},
				"shipTo": {
					"geoPointValue": {
						"latitude": 49.7384,
						"longitude": 13.3736
					}
				},
				"tags": {
					"arrayValue": {
						"values": [
							{
								"stringValue": "express"
							}
						]
					}
				}
			},
			"createTime": "2026-04-11T06:31:08.263Z",
			"updateTime": "2026-04-11T06:31:08.263Z"
		},
		{
			"name": "projects/shop/databases/(default)/documents/orders/ORD-202600004",
			"fields": {
				"customer": {
					"stringValue": "Jan Novak"
				},
				"status": {
					"stringValue": "shipped"
				},
				"items": {
					"integerValue": "1"
				},
				"total": {
					"doubleValue": 32.5
				},
				"currency": {
					"stringValue": "CZK"
				},
				"placedAt": {
					"timestampValue": "2026-08-05T09:24:34.186Z"
				},
				"express": {
					"booleanValue": true
				},
				"shipTo": {
					"geoPointValue": {
						"latitude": 50.0755,
						"longitude": 14.4378
					}
				},
				"tags": {
					"arrayValue": {
						"values": [
							{
								"stringValue": "express"
							}
						]
					}
				}
			},
			"createTime": "2026-08-05T09:24:34.186Z",
			"updateTime": "2026-08-05T09:24:34.186Z"
		},
		{
			"name": "projects/shop/databases/(default)/documents/orders/ORD-202600005",
			"fields": {
				"customer": {
					"stringValue": "Dan Berg"
				},
				"status": {
					"stringValue": "paid"
				},
				"items": {
					"integerValue": "2"
				},
				"total": {
					"doubleValue": 244.55
				},
				"currency": {
					"stringValue": "EUR"
				},
				"placedAt": {
					"timestampValue": "2026-07-19T06:32:30.362Z"
				},
				"express": {
					"booleanValue": false
				},
				"shipTo": {
					"geoPointValue": {
						"latitude": 49.1951,
						"longitude": 16.6068
					}
				},
				"tags": {
					"arrayValue": {}
				}
			},
			"createTime": "2026-07-19T06:32:30.362Z",
			"updateTime": "2026-07-19T06:32:30.362Z"
		},
		{
			"name": "projects/shop/databases/(default)/documents/orders/ORD-202600006",
			"fields": {
				"customer": {
					"stringValue": "Ann Silva"
				},
				"status": {
					"stringValue": "delivered"
				},
				"items": {
					"integerValue": "9"
				},
				"total": {
					"doubleValue": 587
				},
				"currency": {
					"stringValue": "EUR"
				},
				"placedAt": {
					"timestampValue": "2026-03-13T00:52:58.594Z"
				},
				"express": {
					"booleanValue": false
				},
				"shipTo": {
					"geoPointValue": {
						"latitude": 49.7384,
						"longitude": 13.3736
					}
				},
				"tags": {
					"arrayValue": {}
				}
			},
			"createTime": "2026-03-13T00:52:58.594Z",
			"updateTime": "2026-03-13T00:52:58.594Z"
		}
	]
}
```
