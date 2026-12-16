/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/batch_auction.json`.
 */
export type BatchAuction = {
  "address": "9mhtVfX7pJjgzdW7AUyw95kySVxuqfCE8eLvNKoVC1jj",
  "metadata": {
    "name": "batchAuction",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Sealed periodic call auction for tokenized stocks on a MagicBlock Private Ephemeral Rollup"
  },
  "instructions": [
    {
      "name": "cancelOrder",
      "docs": [
        "Withdraw an open order before its next batch. Funds come back on `claim`."
      ],
      "discriminator": [
        95,
        129,
        237,
        240,
        8,
        49,
        223,
        132
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "trader",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  97,
                  100,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "trader.market",
                "account": "trader"
              },
              {
                "kind": "account",
                "path": "trader.owner",
                "account": "trader"
              }
            ]
          }
        },
        {
          "name": "book",
          "writable": true
        },
        {
          "name": "sessionToken",
          "optional": true
        }
      ],
      "args": [
        {
          "name": "slot",
          "type": "u8"
        }
      ]
    },
    {
      "name": "checkpointTape",
      "docs": [
        "Commit the public Tape to Solana without undelegating (anyone may call).",
        "Capped below the validator's 10-plain-commit limit per delegation."
      ],
      "discriminator": [
        120,
        220,
        109,
        82,
        179,
        235,
        71,
        240
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "tape",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  97,
                  112,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "tape.market",
                "account": "tape"
              }
            ]
          }
        },
        {
          "name": "magicProgram",
          "address": "Magic11111111111111111111111111111111111111"
        },
        {
          "name": "magicContext",
          "writable": true,
          "address": "MagicContext1111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "claim",
      "docs": [
        "Credit fills and unused locked funds of a finished order to the Trader,",
        "then zero the slot so nothing about it can reach Solana."
      ],
      "discriminator": [
        62,
        198,
        214,
        193,
        213,
        159,
        108,
        210
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "trader",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  97,
                  100,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "trader.market",
                "account": "trader"
              },
              {
                "kind": "account",
                "path": "trader.owner",
                "account": "trader"
              }
            ]
          }
        },
        {
          "name": "book",
          "writable": true
        },
        {
          "name": "sessionToken",
          "optional": true
        }
      ],
      "args": [
        {
          "name": "slot",
          "type": "u8"
        }
      ]
    },
    {
      "name": "clearBatch",
      "docs": [
        "One batch. Callable only as instruction 0 of this book's Hydra crank."
      ],
      "discriminator": [
        194,
        215,
        191,
        209,
        220,
        20,
        81,
        102
      ],
      "accounts": [
        {
          "name": "book",
          "writable": true
        },
        {
          "name": "tape",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  97,
                  112,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "tape.market",
                "account": "tape"
              }
            ]
          },
          "relations": [
            "book"
          ]
        },
        {
          "name": "instructionsSysvar",
          "address": "Sysvar1nstructions1111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "closeTraderSession",
      "docs": [
        "Owner leaves the session: close the private permission and commit +",
        "undelegate the Trader so its final balances can be withdrawn on Solana."
      ],
      "discriminator": [
        51,
        80,
        230,
        21,
        61,
        68,
        251,
        62
      ],
      "accounts": [
        {
          "name": "owner",
          "writable": true,
          "signer": true,
          "relations": [
            "trader"
          ]
        },
        {
          "name": "trader",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  97,
                  100,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "trader.market",
                "account": "trader"
              },
              {
                "kind": "account",
                "path": "owner"
              }
            ]
          }
        },
        {
          "name": "permission",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  101,
                  114,
                  109,
                  105,
                  115,
                  115,
                  105,
                  111,
                  110,
                  58
                ]
              },
              {
                "kind": "account",
                "path": "trader"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                136,
                161,
                10,
                196,
                33,
                152,
                1,
                214,
                246,
                106,
                29,
                60,
                6,
                152,
                192,
                102,
                169,
                175,
                212,
                217,
                180,
                252,
                231,
                71,
                151,
                141,
                209,
                5,
                168,
                212,
                103,
                82
              ]
            }
          }
        },
        {
          "name": "vault",
          "writable": true,
          "address": "MagicVau1t999999999999999999999999999999999"
        },
        {
          "name": "permissionProgram",
          "address": "ACLseoPoyC3cBqoUtkbjZ4aDrkurZW86v19pXz2XQnp1"
        },
        {
          "name": "magicProgram",
          "address": "Magic11111111111111111111111111111111111111"
        },
        {
          "name": "magicContext",
          "writable": true,
          "address": "MagicContext1111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "delegateBook",
      "docs": [
        "Delegate the Book to the Private ER. Pass the TEE validator as `validator`."
      ],
      "discriminator": [
        175,
        120,
        231,
        223,
        36,
        212,
        159,
        143
      ],
      "accounts": [
        {
          "name": "authority",
          "signer": true,
          "relations": [
            "market"
          ]
        },
        {
          "name": "market"
        },
        {
          "name": "bufferBook",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  117,
                  102,
                  102,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "book"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                130,
                81,
                72,
                116,
                137,
                226,
                176,
                242,
                127,
                110,
                62,
                226,
                161,
                7,
                185,
                222,
                247,
                176,
                56,
                190,
                146,
                69,
                230,
                29,
                152,
                116,
                248,
                63,
                115,
                2,
                101,
                230
              ]
            }
          }
        },
        {
          "name": "delegationRecordBook",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  101,
                  108,
                  101,
                  103,
                  97,
                  116,
                  105,
                  111,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "book"
              }
            ],
            "program": {
              "kind": "account",
              "path": "delegationProgram"
            }
          }
        },
        {
          "name": "delegationMetadataBook",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  101,
                  108,
                  101,
                  103,
                  97,
                  116,
                  105,
                  111,
                  110,
                  45,
                  109,
                  101,
                  116,
                  97,
                  100,
                  97,
                  116,
                  97
                ]
              },
              {
                "kind": "account",
                "path": "book"
              }
            ],
            "program": {
              "kind": "account",
              "path": "delegationProgram"
            }
          }
        },
        {
          "name": "book",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  111,
                  111,
                  107
                ]
              },
              {
                "kind": "account",
                "path": "market"
              }
            ]
          }
        },
        {
          "name": "validator",
          "optional": true
        },
        {
          "name": "ownerProgram",
          "address": "9mhtVfX7pJjgzdW7AUyw95kySVxuqfCE8eLvNKoVC1jj"
        },
        {
          "name": "delegationProgram",
          "address": "DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "delegateTape",
      "docs": [
        "Delegate the Tape to the same validator as the Book."
      ],
      "discriminator": [
        179,
        120,
        121,
        210,
        179,
        103,
        235,
        217
      ],
      "accounts": [
        {
          "name": "authority",
          "signer": true,
          "relations": [
            "market"
          ]
        },
        {
          "name": "market"
        },
        {
          "name": "bufferTape",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  117,
                  102,
                  102,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "tape"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                130,
                81,
                72,
                116,
                137,
                226,
                176,
                242,
                127,
                110,
                62,
                226,
                161,
                7,
                185,
                222,
                247,
                176,
                56,
                190,
                146,
                69,
                230,
                29,
                152,
                116,
                248,
                63,
                115,
                2,
                101,
                230
              ]
            }
          }
        },
        {
          "name": "delegationRecordTape",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  101,
                  108,
                  101,
                  103,
                  97,
                  116,
                  105,
                  111,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "tape"
              }
            ],
            "program": {
              "kind": "account",
              "path": "delegationProgram"
            }
          }
        },
        {
          "name": "delegationMetadataTape",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  101,
                  108,
                  101,
                  103,
                  97,
                  116,
                  105,
                  111,
                  110,
                  45,
                  109,
                  101,
                  116,
                  97,
                  100,
                  97,
                  116,
                  97
                ]
              },
              {
                "kind": "account",
                "path": "tape"
              }
            ],
            "program": {
              "kind": "account",
              "path": "delegationProgram"
            }
          }
        },
        {
          "name": "tape",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  97,
                  112,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "market"
              }
            ]
          }
        },
        {
          "name": "validator",
          "optional": true
        },
        {
          "name": "ownerProgram",
          "address": "9mhtVfX7pJjgzdW7AUyw95kySVxuqfCE8eLvNKoVC1jj"
        },
        {
          "name": "delegationProgram",
          "address": "DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "delegateTrader",
      "docs": [
        "Delegate the caller's Trader account to the same validator as the Book."
      ],
      "discriminator": [
        3,
        164,
        192,
        106,
        119,
        91,
        122,
        224
      ],
      "accounts": [
        {
          "name": "owner",
          "signer": true
        },
        {
          "name": "market"
        },
        {
          "name": "bufferTrader",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  117,
                  102,
                  102,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "trader"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                130,
                81,
                72,
                116,
                137,
                226,
                176,
                242,
                127,
                110,
                62,
                226,
                161,
                7,
                185,
                222,
                247,
                176,
                56,
                190,
                146,
                69,
                230,
                29,
                152,
                116,
                248,
                63,
                115,
                2,
                101,
                230
              ]
            }
          }
        },
        {
          "name": "delegationRecordTrader",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  101,
                  108,
                  101,
                  103,
                  97,
                  116,
                  105,
                  111,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "trader"
              }
            ],
            "program": {
              "kind": "account",
              "path": "delegationProgram"
            }
          }
        },
        {
          "name": "delegationMetadataTrader",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  101,
                  108,
                  101,
                  103,
                  97,
                  116,
                  105,
                  111,
                  110,
                  45,
                  109,
                  101,
                  116,
                  97,
                  100,
                  97,
                  116,
                  97
                ]
              },
              {
                "kind": "account",
                "path": "trader"
              }
            ],
            "program": {
              "kind": "account",
              "path": "delegationProgram"
            }
          }
        },
        {
          "name": "trader",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  97,
                  100,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "market"
              },
              {
                "kind": "account",
                "path": "owner"
              }
            ]
          }
        },
        {
          "name": "validator",
          "optional": true
        },
        {
          "name": "ownerProgram",
          "address": "9mhtVfX7pJjgzdW7AUyw95kySVxuqfCE8eLvNKoVC1jj"
        },
        {
          "name": "delegationProgram",
          "address": "DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "deposit",
      "docs": [
        "Move SPL tokens into the market vaults. Only possible while the Trader is",
        "undelegated: a delegated Trader is owned by the Delegation Program on Solana,",
        "so `Account<Trader>` rejects it."
      ],
      "discriminator": [
        242,
        35,
        198,
        137,
        82,
        225,
        242,
        182
      ],
      "accounts": [
        {
          "name": "owner",
          "signer": true,
          "relations": [
            "trader"
          ]
        },
        {
          "name": "market",
          "relations": [
            "trader"
          ]
        },
        {
          "name": "trader",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  97,
                  100,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "market"
              },
              {
                "kind": "account",
                "path": "owner"
              }
            ]
          }
        },
        {
          "name": "ownerBase",
          "writable": true
        },
        {
          "name": "ownerQuote",
          "writable": true
        },
        {
          "name": "baseVault",
          "writable": true,
          "relations": [
            "market"
          ]
        },
        {
          "name": "quoteVault",
          "writable": true,
          "relations": [
            "market"
          ]
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "baseAmount",
          "type": "u64"
        },
        {
          "name": "quoteAmount",
          "type": "u64"
        }
      ]
    },
    {
      "name": "endSession",
      "docs": [
        "End of session: requires every order slot claimed (book is all zeroes),",
        "closes the Book permission and commits + undelegates Book and Tape."
      ],
      "discriminator": [
        11,
        244,
        61,
        154,
        212,
        249,
        15,
        66
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true,
          "relations": [
            "book"
          ]
        },
        {
          "name": "book",
          "writable": true
        },
        {
          "name": "tape",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  97,
                  112,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "tape.market",
                "account": "tape"
              }
            ]
          },
          "relations": [
            "book"
          ]
        },
        {
          "name": "bookPermission",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  101,
                  114,
                  109,
                  105,
                  115,
                  115,
                  105,
                  111,
                  110,
                  58
                ]
              },
              {
                "kind": "account",
                "path": "book"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                136,
                161,
                10,
                196,
                33,
                152,
                1,
                214,
                246,
                106,
                29,
                60,
                6,
                152,
                192,
                102,
                169,
                175,
                212,
                217,
                180,
                252,
                231,
                71,
                151,
                141,
                209,
                5,
                168,
                212,
                103,
                82
              ]
            }
          }
        },
        {
          "name": "vault",
          "writable": true,
          "address": "MagicVau1t999999999999999999999999999999999"
        },
        {
          "name": "permissionProgram",
          "address": "ACLseoPoyC3cBqoUtkbjZ4aDrkurZW86v19pXz2XQnp1"
        },
        {
          "name": "magicProgram",
          "address": "Magic11111111111111111111111111111111111111"
        },
        {
          "name": "magicContext",
          "writable": true,
          "address": "MagicContext1111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "forceClaimAll",
      "docs": [
        "After the session's last batch, the market authority settles every order a",
        "trader left unclaimed, crediting that trader's own account (never the",
        "authority's), so the book can be scrubbed and undelegated. The authority",
        "still cannot read the book: it finds traders from public deposit txs."
      ],
      "discriminator": [
        99,
        86,
        158,
        229,
        103,
        7,
        222,
        186
      ],
      "accounts": [
        {
          "name": "authority",
          "signer": true,
          "relations": [
            "book"
          ]
        },
        {
          "name": "book",
          "writable": true
        },
        {
          "name": "trader",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  97,
                  100,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "trader.market",
                "account": "trader"
              },
              {
                "kind": "account",
                "path": "trader.owner",
                "account": "trader"
              }
            ]
          }
        }
      ],
      "args": []
    },
    {
      "name": "initMarket",
      "docs": [
        "Create the market, its custody vaults, the Book and the Tape. Pre-funds the",
        "Book so that on the ER it can pay its ephemeral permission rent and the",
        "Hydra crank's ephemeral rent (the user's wallet cannot pay there)."
      ],
      "discriminator": [
        33,
        253,
        15,
        116,
        89,
        25,
        127,
        236
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "baseMint"
        },
        {
          "name": "quoteMint"
        },
        {
          "name": "market",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  109,
                  97,
                  114,
                  107,
                  101,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "baseMint"
              },
              {
                "kind": "account",
                "path": "quoteMint"
              },
              {
                "kind": "account",
                "path": "authority"
              }
            ]
          }
        },
        {
          "name": "book",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  111,
                  111,
                  107
                ]
              },
              {
                "kind": "account",
                "path": "market"
              }
            ]
          }
        },
        {
          "name": "tape",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  97,
                  112,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "market"
              }
            ]
          }
        },
        {
          "name": "baseVault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "market"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "baseMint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "quoteVault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "account",
                "path": "market"
              },
              {
                "kind": "const",
                "value": [
                  6,
                  221,
                  246,
                  225,
                  215,
                  101,
                  161,
                  147,
                  217,
                  203,
                  225,
                  70,
                  206,
                  235,
                  121,
                  172,
                  28,
                  180,
                  133,
                  237,
                  95,
                  91,
                  55,
                  145,
                  58,
                  140,
                  245,
                  133,
                  126,
                  255,
                  0,
                  169
                ]
              },
              {
                "kind": "account",
                "path": "quoteMint"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                140,
                151,
                37,
                143,
                78,
                36,
                137,
                241,
                187,
                61,
                16,
                41,
                20,
                142,
                13,
                131,
                11,
                90,
                19,
                153,
                218,
                255,
                16,
                132,
                4,
                142,
                123,
                216,
                219,
                233,
                248,
                89
              ]
            }
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "associatedTokenProgram",
          "address": "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "args",
          "type": {
            "defined": {
              "name": "initMarketArgs"
            }
          }
        }
      ]
    },
    {
      "name": "initTraderPermission",
      "docs": [
        "Make the caller's Trader readable only by its owner. Required before trading."
      ],
      "discriminator": [
        139,
        192,
        28,
        185,
        155,
        21,
        34,
        12
      ],
      "accounts": [
        {
          "name": "owner",
          "signer": true,
          "relations": [
            "trader"
          ]
        },
        {
          "name": "trader",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  97,
                  100,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "trader.market",
                "account": "trader"
              },
              {
                "kind": "account",
                "path": "owner"
              }
            ]
          }
        },
        {
          "name": "permission",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  101,
                  114,
                  109,
                  105,
                  115,
                  115,
                  105,
                  111,
                  110,
                  58
                ]
              },
              {
                "kind": "account",
                "path": "trader"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                136,
                161,
                10,
                196,
                33,
                152,
                1,
                214,
                246,
                106,
                29,
                60,
                6,
                152,
                192,
                102,
                169,
                175,
                212,
                217,
                180,
                252,
                231,
                71,
                151,
                141,
                209,
                5,
                168,
                212,
                103,
                82
              ]
            }
          }
        },
        {
          "name": "vault",
          "writable": true,
          "address": "MagicVau1t999999999999999999999999999999999"
        },
        {
          "name": "magicProgram",
          "address": "Magic11111111111111111111111111111111111111"
        },
        {
          "name": "permissionProgram",
          "address": "ACLseoPoyC3cBqoUtkbjZ4aDrkurZW86v19pXz2XQnp1"
        }
      ],
      "args": []
    },
    {
      "name": "openTrader",
      "docs": [
        "Open a trader account and pre-fund it for its owner-only ephemeral permission."
      ],
      "discriminator": [
        223,
        155,
        155,
        23,
        151,
        167,
        170,
        229
      ],
      "accounts": [
        {
          "name": "owner",
          "writable": true,
          "signer": true
        },
        {
          "name": "market"
        },
        {
          "name": "trader",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  97,
                  100,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "market"
              },
              {
                "kind": "account",
                "path": "owner"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "placeOrder",
      "docs": [
        "Submit a sealed limit order. Funds are locked at the limit price; any price",
        "improvement is returned on claim. Signed by the owner or their session key."
      ],
      "discriminator": [
        51,
        194,
        155,
        175,
        109,
        130,
        96,
        106
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "trader",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  97,
                  100,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "trader.market",
                "account": "trader"
              },
              {
                "kind": "account",
                "path": "trader.owner",
                "account": "trader"
              }
            ]
          }
        },
        {
          "name": "book",
          "writable": true
        },
        {
          "name": "sessionToken",
          "optional": true
        }
      ],
      "args": [
        {
          "name": "side",
          "type": "u8"
        },
        {
          "name": "priceTicks",
          "type": "u64"
        },
        {
          "name": "qtyLots",
          "type": "u64"
        },
        {
          "name": "ttlBatches",
          "type": "u64"
        }
      ]
    },
    {
      "name": "processUndelegation",
      "discriminator": [
        196,
        28,
        41,
        206,
        48,
        37,
        51,
        167
      ],
      "accounts": [
        {
          "name": "baseAccount",
          "writable": true
        },
        {
          "name": "buffer",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  117,
                  110,
                  100,
                  101,
                  108,
                  101,
                  103,
                  97,
                  116,
                  101,
                  45,
                  98,
                  117,
                  102,
                  102,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "baseAccount"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                181,
                183,
                0,
                225,
                242,
                87,
                58,
                192,
                204,
                6,
                34,
                1,
                52,
                74,
                207,
                151,
                184,
                53,
                6,
                235,
                140,
                229,
                25,
                152,
                204,
                98,
                126,
                24,
                147,
                128,
                167,
                62
              ]
            }
          }
        },
        {
          "name": "payer",
          "writable": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "accountSeeds",
          "type": {
            "vec": "bytes"
          }
        }
      ]
    },
    {
      "name": "reopenBook",
      "docs": [
        "Start a new session after the previous one was undelegated (base layer)."
      ],
      "discriminator": [
        60,
        42,
        0,
        146,
        195,
        47,
        186,
        20
      ],
      "accounts": [
        {
          "name": "authority",
          "signer": true,
          "relations": [
            "book"
          ]
        },
        {
          "name": "book",
          "writable": true
        }
      ],
      "args": []
    },
    {
      "name": "startSession",
      "docs": [
        "Seal the Book (permission with no members) and create the Hydra crank that",
        "runs `clear_batch` every `interval_slots` for `session_batches` batches."
      ],
      "discriminator": [
        23,
        227,
        111,
        142,
        212,
        230,
        3,
        175
      ],
      "accounts": [
        {
          "name": "authority",
          "writable": true,
          "signer": true,
          "relations": [
            "book"
          ]
        },
        {
          "name": "book",
          "writable": true
        },
        {
          "name": "tape",
          "relations": [
            "book"
          ]
        },
        {
          "name": "bookPermission",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  112,
                  101,
                  114,
                  109,
                  105,
                  115,
                  115,
                  105,
                  111,
                  110,
                  58
                ]
              },
              {
                "kind": "account",
                "path": "book"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                136,
                161,
                10,
                196,
                33,
                152,
                1,
                214,
                246,
                106,
                29,
                60,
                6,
                152,
                192,
                102,
                169,
                175,
                212,
                217,
                180,
                252,
                231,
                71,
                151,
                141,
                209,
                5,
                168,
                212,
                103,
                82
              ]
            }
          }
        },
        {
          "name": "crank",
          "writable": true
        },
        {
          "name": "vault",
          "writable": true,
          "address": "MagicVau1t999999999999999999999999999999999"
        },
        {
          "name": "magicProgram",
          "address": "Magic11111111111111111111111111111111111111"
        },
        {
          "name": "permissionProgram",
          "address": "ACLseoPoyC3cBqoUtkbjZ4aDrkurZW86v19pXz2XQnp1"
        },
        {
          "name": "hydraProgram",
          "address": "eHyd5BU8QffvHi4GnXwxrK4WpS7pM2x9UGKHBWii7mf"
        }
      ],
      "args": [
        {
          "name": "args",
          "type": {
            "defined": {
              "name": "startSessionArgs"
            }
          }
        }
      ]
    },
    {
      "name": "syncReceipts",
      "docs": [
        "Copy the caller's own order status from the sealed book into their",
        "owner-only Trader receipts. Reveals nothing about anyone else's orders."
      ],
      "discriminator": [
        135,
        23,
        237,
        239,
        245,
        134,
        216,
        37
      ],
      "accounts": [
        {
          "name": "signer",
          "writable": true,
          "signer": true
        },
        {
          "name": "trader",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  97,
                  100,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "trader.market",
                "account": "trader"
              },
              {
                "kind": "account",
                "path": "trader.owner",
                "account": "trader"
              }
            ]
          }
        },
        {
          "name": "book",
          "writable": true
        },
        {
          "name": "sessionToken",
          "optional": true
        }
      ],
      "args": []
    },
    {
      "name": "withdraw",
      "docs": [
        "Withdraw free balances (as committed back from the ER) to the owner's ATAs."
      ],
      "discriminator": [
        183,
        18,
        70,
        156,
        148,
        109,
        161,
        34
      ],
      "accounts": [
        {
          "name": "owner",
          "signer": true,
          "relations": [
            "trader"
          ]
        },
        {
          "name": "market",
          "relations": [
            "trader"
          ]
        },
        {
          "name": "trader",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  97,
                  100,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "market"
              },
              {
                "kind": "account",
                "path": "owner"
              }
            ]
          }
        },
        {
          "name": "ownerBase",
          "writable": true
        },
        {
          "name": "ownerQuote",
          "writable": true
        },
        {
          "name": "baseVault",
          "writable": true,
          "relations": [
            "market"
          ]
        },
        {
          "name": "quoteVault",
          "writable": true,
          "relations": [
            "market"
          ]
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "baseAmount",
          "type": "u64"
        },
        {
          "name": "quoteAmount",
          "type": "u64"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "book",
      "discriminator": [
        121,
        34,
        121,
        35,
        91,
        62,
        85,
        222
      ]
    },
    {
      "name": "market",
      "discriminator": [
        219,
        190,
        213,
        55,
        0,
        227,
        198,
        154
      ]
    },
    {
      "name": "tape",
      "discriminator": [
        60,
        19,
        137,
        0,
        97,
        74,
        23,
        131
      ]
    },
    {
      "name": "trader",
      "discriminator": [
        74,
        133,
        32,
        105,
        47,
        50,
        5,
        238
      ]
    }
  ],
  "events": [
    {
      "name": "batchCleared",
      "discriminator": [
        8,
        207,
        38,
        149,
        136,
        1,
        85,
        160
      ]
    },
    {
      "name": "orderAccepted",
      "discriminator": [
        221,
        229,
        40,
        47,
        184,
        34,
        195,
        162
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "invalidParams",
      "msg": "Invalid parameters"
    },
    {
      "code": 6001,
      "name": "overflow",
      "msg": "Arithmetic overflow"
    },
    {
      "code": 6002,
      "name": "insufficientFunds",
      "msg": "Insufficient free balance"
    },
    {
      "code": 6003,
      "name": "bookFull",
      "msg": "Book has no free order slot"
    },
    {
      "code": 6004,
      "name": "wrongSessionState",
      "msg": "Session is not in the required state"
    },
    {
      "code": 6005,
      "name": "traderNotPrivate",
      "msg": "Trader account is not private yet: call init_trader_permission"
    },
    {
      "code": 6006,
      "name": "notOrderOwner",
      "msg": "Order belongs to another trader"
    },
    {
      "code": 6007,
      "name": "orderNotOpen",
      "msg": "Order is not open"
    },
    {
      "code": 6008,
      "name": "orderStillOpen",
      "msg": "Order is still open"
    },
    {
      "code": 6009,
      "name": "ordersOutstanding",
      "msg": "Unclaimed orders remain"
    },
    {
      "code": 6010,
      "name": "wrongCrank",
      "msg": "Crank account does not match the expected Hydra PDA"
    },
    {
      "code": 6011,
      "name": "wrongMarket",
      "msg": "Trader belongs to another market"
    },
    {
      "code": 6012,
      "name": "checkpointLimit",
      "msg": "Tape checkpoint limit reached for this delegation"
    },
    {
      "code": 6013,
      "name": "tooManyOrders",
      "msg": "Trader already has the maximum number of unclaimed orders"
    }
  ],
  "types": [
    {
      "name": "batchCleared",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "batchNo",
            "type": "u64"
          },
          {
            "name": "priceTicks",
            "type": "u64"
          },
          {
            "name": "volumeLots",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "book",
      "docs": [
        "The sealed order book. Delegated to the TEE validator (Private ER) with an",
        "ephemeral permission that has no members: no wallet, including the market",
        "operator, can read it. Only program logic inside the TEE sees the orders.",
        "It must be empty (every slot claimed and zeroed) before it may be undelegated,",
        "so no order ever reaches Solana in plaintext."
      ],
      "serialization": "bytemuck",
      "repr": {
        "kind": "c"
      },
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "market",
            "type": "pubkey"
          },
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "tape",
            "type": "pubkey"
          },
          {
            "name": "crank",
            "docs": [
              "Hydra crank allowed to call `clear_batch`."
            ],
            "type": "pubkey"
          },
          {
            "name": "lotSize",
            "type": "u64"
          },
          {
            "name": "tickSize",
            "type": "u64"
          },
          {
            "name": "intervalSlots",
            "type": "u64"
          },
          {
            "name": "sessionBatches",
            "type": "u64"
          },
          {
            "name": "batchNo",
            "docs": [
              "Number of batches cleared in the current session."
            ],
            "type": "u64"
          },
          {
            "name": "nextSeq",
            "type": "u64"
          },
          {
            "name": "openOrders",
            "type": "u16"
          },
          {
            "name": "usedSlots",
            "type": "u16"
          },
          {
            "name": "status",
            "type": "u8"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "pad",
            "type": {
              "array": [
                "u8",
                2
              ]
            }
          },
          {
            "name": "orders",
            "type": {
              "array": [
                {
                  "defined": {
                    "name": "order"
                  }
                },
                48
              ]
            }
          }
        ]
      }
    },
    {
      "name": "initMarketArgs",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "lotSize",
            "type": "u64"
          },
          {
            "name": "tickSize",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "market",
      "docs": [
        "Public market config. Lives on Solana and is never delegated."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "baseMint",
            "docs": [
              "SPL mint of the tokenized stock (base asset)."
            ],
            "type": "pubkey"
          },
          {
            "name": "quoteMint",
            "docs": [
              "SPL mint of the quote stablecoin (e.g. USDC)."
            ],
            "type": "pubkey"
          },
          {
            "name": "baseVault",
            "docs": [
              "Market-PDA-owned ATAs. Custody stays on Solana, never delegated."
            ],
            "type": "pubkey"
          },
          {
            "name": "quoteVault",
            "type": "pubkey"
          },
          {
            "name": "book",
            "type": "pubkey"
          },
          {
            "name": "tape",
            "type": "pubkey"
          },
          {
            "name": "lotSize",
            "docs": [
              "Base atoms per lot."
            ],
            "type": "u64"
          },
          {
            "name": "tickSize",
            "docs": [
              "Quote atoms per lot per price tick."
            ],
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "order",
      "docs": [
        "Zero-copy: Borsh-deserializing 48 orders onto the 4 KB SBF stack overflows it."
      ],
      "serialization": "bytemuck",
      "repr": {
        "kind": "c"
      },
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "priceTicks",
            "type": "u64"
          },
          {
            "name": "qtyLots",
            "type": "u64"
          },
          {
            "name": "filledLots",
            "type": "u64"
          },
          {
            "name": "locked",
            "docs": [
              "Bid: quote atoms locked at the limit. Ask: base atoms locked."
            ],
            "type": "u64"
          },
          {
            "name": "settledQuote",
            "docs": [
              "Bid: quote atoms paid at clearing prices. Ask: quote atoms received."
            ],
            "type": "u64"
          },
          {
            "name": "expiresAfterBatch",
            "docs": [
              "Last batch number this order may trade in."
            ],
            "type": "u64"
          },
          {
            "name": "seq",
            "docs": [
              "Arrival sequence: tie-break for rounding remainders."
            ],
            "type": "u64"
          },
          {
            "name": "side",
            "type": "u8"
          },
          {
            "name": "status",
            "type": "u8"
          },
          {
            "name": "pad",
            "type": {
              "array": [
                "u8",
                6
              ]
            }
          }
        ]
      }
    },
    {
      "name": "orderAccepted",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "slot",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "print",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "batchNo",
            "type": "u64"
          },
          {
            "name": "priceTicks",
            "type": "u64"
          },
          {
            "name": "volumeLots",
            "type": "u64"
          },
          {
            "name": "slot",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "receipt",
      "docs": [
        "The trader's own copy of one of their orders. The sealed Book is unreadable",
        "even to its traders, so the owner calls `sync_receipts` (gasless, on the ER)",
        "to copy their own fills here, where only they can read them."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "used",
            "type": "bool"
          },
          {
            "name": "slot",
            "type": "u8"
          },
          {
            "name": "side",
            "type": "u8"
          },
          {
            "name": "status",
            "docs": [
              "ORDER_OPEN or ORDER_DONE as last synced from the book."
            ],
            "type": "u8"
          },
          {
            "name": "seq",
            "type": "u64"
          },
          {
            "name": "priceTicks",
            "type": "u64"
          },
          {
            "name": "qtyLots",
            "type": "u64"
          },
          {
            "name": "filledLots",
            "type": "u64"
          },
          {
            "name": "settledQuote",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "sessionTokenV2",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "targetProgram",
            "type": "pubkey"
          },
          {
            "name": "sessionSigner",
            "type": "pubkey"
          },
          {
            "name": "feePayer",
            "type": "pubkey"
          },
          {
            "name": "validUntil",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "startSessionArgs",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "seed",
            "docs": [
              "Crank seed; the crank PDA is `[b\"crank\", book, seed]` under Hydra."
            ],
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "intervalSlots",
            "docs": [
              "ER slots between batches."
            ],
            "type": "u64"
          },
          {
            "name": "sessionBatches",
            "docs": [
              "Batches in this session (the crank's `remaining`)."
            ],
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "tape",
      "docs": [
        "Public outcome of each batch: clearing price and volume only. Delegated to the",
        "same TEE validator with no permission, so anyone can read it on the ER;",
        "checkpoints and the final commit put it on Solana."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "market",
            "type": "pubkey"
          },
          {
            "name": "batchNo",
            "type": "u64"
          },
          {
            "name": "lastPriceTicks",
            "type": "u64"
          },
          {
            "name": "head",
            "type": "u8"
          },
          {
            "name": "checkpoints",
            "type": "u8"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "prints",
            "type": {
              "array": [
                {
                  "defined": {
                    "name": "print"
                  }
                },
                32
              ]
            }
          }
        ]
      }
    },
    {
      "name": "trader",
      "docs": [
        "A trader's balances inside one market. Deposits and withdrawals happen on",
        "Solana while it is undelegated; while delegated to the Private ER it is",
        "readable only by its owner."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "market",
            "type": "pubkey"
          },
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "freeBase",
            "type": "u64"
          },
          {
            "name": "freeQuote",
            "type": "u64"
          },
          {
            "name": "openOrders",
            "docs": [
              "Order slots in the book that belong to this trader and are not yet claimed."
            ],
            "type": "u16"
          },
          {
            "name": "private",
            "docs": [
              "Set once the owner-only ephemeral permission exists on the ER."
            ],
            "type": "bool"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "receipts",
            "type": {
              "array": [
                {
                  "defined": {
                    "name": "receipt"
                  }
                },
                8
              ]
            }
          }
        ]
      }
    }
  ]
};
