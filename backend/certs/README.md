# Certificates

`rds-us-west-2-bundle.pem` holds Amazon RDS's root certificates for us-west-2, from <https://truststore.pki.rds.amazonaws.com/us-west-2/us-west-2-bundle.pem>.

In AWS the API connects to Postgres with `PGSSLMODE=verify-full` and `PGSSLROOTCERT` pointing at this file. The connection is encrypted, and the API checks that the server's certificate was issued by RDS for the database's address, so nothing in between can pose as the database.

The certificates are valid until 2061 or later. Replace the file if the database moves to another region or AWS publishes a new bundle ([AWS docs](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/UsingWithRDS.SSL.html)).
