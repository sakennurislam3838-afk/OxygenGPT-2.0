cmake_minimum_required(VERSION 3.22.1)
project(oxygen_llama LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_POSITION_INDEPENDENT_CODE ON)

set(LLAMA_BUILD_TESTS OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
set(LLAMA_BUILD_SERVER OFF CACHE BOOL "" FORCE)
set(GGML_NATIVE OFF CACHE BOOL "" FORCE)
set(GGML_OPENMP OFF CACHE BOOL "" FORCE)
set(GGML_LLAMAFILE OFF CACHE BOOL "" FORCE)
set(LLAMA_OPENSSL OFF CACHE BOOL "" FORCE)

add_subdirectory(\${CMAKE_CURRENT_LIST_DIR}/../../../../../native/llama.cpp
                 \${CMAKE_CURRENT_BINARY_DIR}/llama.cpp EXCLUDE_FROM_ALL)

add_library(oxygen_llama SHARED llama_jni.cpp)
target_include_directories(oxygen_llama PRIVATE
    \${CMAKE_CURRENT_LIST_DIR}/../../../../../native/llama.cpp/include)
find_library(android-lib android)
find_library(log-lib log)
target_link_libraries(oxygen_llama PRIVATE llama \${android-lib} \${log-lib})
