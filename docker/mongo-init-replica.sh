#!/bin/sh
mongosh --host localhost:27017 --eval '
  try {
    rs.status()
  } catch (error) {
    rs.initiate({ _id: "rs0", members: [{ _id: 0, host: "localhost:27017" }] })
  }
'