from typeguard import check_type

import witness


def test_describe_names_the_witness() -> None:
    assert check_type(witness.describe(), str) == "witness v1: annotations only, byte for byte"
